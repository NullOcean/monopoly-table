import express from 'express';
import path from 'node:path';
import cors from 'cors';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { createGame, publicState, roll, act, BOARD, type Game } from './game.js';

const games = new Map<string, Game>();
const uuidSchema = z.string().uuid();
function findGame(id: string | undefined) {
  if (!id || !uuidSchema.safeParse(id).success) throw Error('A valid gameId UUID is required.');
  const game = games.get(id);
  if (!game) throw Error('No game found for this gameId. Open a new table first.');
  return game;
}
function run(gameId: string | undefined, fn: (game: Game) => unknown) {
  try { return { ok: true, state: fn(findGame(gameId)) }; }
  catch (error) {
    const game = gameId ? games.get(gameId) : undefined;
    return { ok: false, error: error instanceof Error ? error.message : String(error), state: game ? publicState(game) : null };
  }
}

const app = express();
app.use(cors());
app.use(express.json());
app.get('/api/state', (req, res) => {
  const gameId = typeof req.query.gameId === 'string' ? req.query.gameId : undefined;
  if (!gameId) return res.json(null);
  if (!uuidSchema.safeParse(gameId).success) return res.status(400).json({ error: 'gameId must be a UUID.' });
  const game = games.get(gameId);
  if (!game) return res.status(404).json({ error: 'No game found for this gameId.' });
  return res.json(publicState(game));
});
app.post('/api/new', (req, res) => {
  const names = Array.isArray(req.body.names) ? req.body.names : ['You', 'ChatGPT'];
  const tokens = Array.isArray(req.body.tokens) ? req.body.tokens : ['Racecar', 'Top Hat'];
  try {
    const game = createGame(names, tokens);
    games.set(game.id, game);
    return res.json({ ok: true, state: publicState(game) });
  } catch (error) {
    return res.status(400).json({ ok: false, error: error instanceof Error ? error.message : String(error), state: null });
  }
});
app.post('/api/:action', (req, res) => {
  const gameId = typeof req.query.gameId === 'string' ? req.query.gameId : undefined;
  const result = run(gameId, game => req.params.action === 'roll'
    ? roll(game)
    : act(game, req.params.action, { ...req.body, spaceId: req.body?.spaceId, amount: req.body?.amount, message: req.body?.message }));
  return res.status(result.ok ? 200 : 400).json(result);
});

function makeMcp() {
  const server = new McpServer({ name: 'monopoly-table', version: '1.0.0' });
  const result = (fn: () => unknown) => {
    try { return { content: [{ type: 'text' as const, text: JSON.stringify({ ok: true, state: fn() }) }] }; }
    catch (error) {
      return { content: [{ type: 'text' as const, text: JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }) }], isError: true };
    }
  };
  const gameResult = (gameId: string, fn: (game: Game) => unknown) => result(() => fn(findGame(gameId)));
  const gameId = { gameId: z.string().uuid().describe('UUID returned by create_game; identifies the shared table in the browser URL.') };

  server.tool('get_game_link', 'Get the browser link for an existing game. Share the returned URL so players can open the same table.', gameId, async ({ gameId }) => result(() => {
    const game = findGame(gameId);
    return { gameId: game.id, url: `https://monopoly-table-production.up.railway.app/?gameId=${encodeURIComponent(game.id)}` };
  }));

  server.tool('create_game', 'Start a new classic Monopoly table and return its UUID. Open the front-end at /?gameId=<UUID> to watch and control this exact game. 2–8 players; each starts with $1,500.', { players: z.array(z.object({ name: z.string(), token: z.string().optional() })).min(2).max(8).optional() }, async ({ players }) => result(() => {
    const game = createGame(players?.map(player => player.name), players?.map(player => player.token || 'Racecar'));
    games.set(game.id, game);
    return publicState(game);
  }));
  server.tool('get_game_state', 'Read the board, turn, money, deeds, phase, legal action context, winner, and recent log for the gameId returned by create_game.', gameId, async ({ gameId }) => gameResult(gameId, game => publicState(game)));
  server.tool('roll_dice', 'Roll two fair six-sided dice for the current player and resolve movement and landing effects.', gameId, async ({ gameId }) => gameResult(gameId, game => roll(game)));
  server.tool('buy_property', 'Buy the unowned property where the current player landed.', gameId, async ({ gameId }) => gameResult(gameId, game => act(game, 'buy')));
  server.tool('decline_property', 'Decline to buy the landed property and begin its mandatory bank auction.', gameId, async ({ gameId }) => gameResult(gameId, game => act(game, 'decline')));
  server.tool('bid_auction', 'Submit an auction bid above the current high bid, up to available cash.', { ...gameId, amount: z.number().int().positive() }, async ({ gameId, amount }) => gameResult(gameId, game => act(game, 'bid', { amount })));
  server.tool('pass_auction', 'Pass from the current auction.', gameId, async ({ gameId }) => gameResult(gameId, game => act(game, 'pass_auction')));
  server.tool('end_turn', 'Finish the current turn or take the extra roll after doubles.', gameId, async ({ gameId }) => gameResult(gameId, game => act(game, 'end_turn')));
  server.tool('pay_jail_fine', 'Pay $50 to leave Jail before rolling.', gameId, async ({ gameId }) => gameResult(gameId, game => act(game, 'jail_fine')));
  server.tool('use_jail_card', 'Use a held Get Out of Jail Free card to leave Jail.', gameId, async ({ gameId }) => gameResult(gameId, game => act(game, 'jail_card')));
  server.tool('mortgage_property', 'Mortgage an owned deed with no buildings in its color group.', { ...gameId, spaceId: z.number().int().min(0).max(39) }, async ({ gameId, spaceId }) => gameResult(gameId, game => act(game, 'mortgage', { spaceId })));
  server.tool('unmortgage_property', 'Unmortgage an owned deed by paying its mortgage value plus 10% interest.', { ...gameId, spaceId: z.number().int().min(0).max(39) }, async ({ gameId, spaceId }) => gameResult(gameId, game => act(game, 'unmortgage', { spaceId })));
  server.tool('build_house_or_hotel', 'Build evenly across a complete color group.', { ...gameId, spaceId: z.number().int().min(0).max(39) }, async ({ gameId, spaceId }) => gameResult(gameId, game => act(game, 'build', { spaceId })));
  server.tool('sell_building', 'Sell houses or hotels to the Bank while obeying even-building rules.', { ...gameId, spaceId: z.number().int().min(0).max(39) }, async ({ gameId, spaceId }) => gameResult(gameId, game => act(game, 'sell_building', { spaceId })));
  server.tool('send_banter', 'Post table talk without changing rules, money, or ownership.', { ...gameId, message: z.string().min(1).max(500) }, async ({ gameId, message }) => gameResult(gameId, game => act(game, 'chat', { message })));
  server.tool('get_board_reference', 'Return all 40 classic US Monopoly spaces in order, including prices, rent schedules, building costs, taxes and categories.', {}, async () => ({ content: [{ type: 'text', text: JSON.stringify(BOARD) }] }));
  return server;
}

app.post('/mcp', async (req, res) => {
  const server = makeMcp();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { void transport.close(); void server.close(); });
  try { await server.connect(transport); await transport.handleRequest(req, res, req.body); }
  catch (error) { if (!res.headersSent) res.status(500).json({ error: String(error) }); }
});
app.get('/mcp', (_req, res) => res.status(405).send('Use Streamable HTTP POST for MCP requests.'));
app.delete('/mcp', (_req, res) => res.status(405).send('Stateless MCP transport.'));
app.use(express.static(path.resolve('dist')));
app.get('*', (_req, res) => res.sendFile(path.resolve('dist/index.html')));

const port = Number(process.env.PORT || 3001);
app.listen(port, '0.0.0.0', () => console.log(`Monopoly Table API and MCP listening on :${port}`));
