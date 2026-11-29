import express from 'express';
import path from 'node:path';
import cors from 'cors';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { createGame, publicState, roll, act, BOARD, type Game } from './game.js';

let game:Game|null=null;
function ensure(){if(!game)throw Error('No game exists. Call create_game first.');return game;}
function run(fn:()=>unknown){try{return {ok:true,state:fn()};}catch(e){return {ok:false,error:e instanceof Error?e.message:String(e),state:game?publicState(game):null};}}
const app=express();app.use(cors());app.use(express.json());
app.get('/api/state',(_req,res)=>res.json(game?publicState(game):null));
app.post('/api/new',(_req,res)=>{const names=Array.isArray(_req.body.names)?_req.body.names:['You','ChatGPT'];const tokens=Array.isArray(_req.body.tokens)?_req.body.tokens:['Racecar','Top Hat'];const r=run(()=>{game=createGame(names,tokens);return publicState(game);});res.status(r.ok?200:400).json(r);});
app.post('/api/:action',(req,res)=>{const r=run(()=>{const g=ensure();return req.params.action==='roll'?roll(g):act(g,req.params.action,{...req.body,spaceId:req.body?.spaceId,amount:req.body?.amount,message:req.body?.message});});res.status(r.ok?200:400).json(r);});

function makeMcp(){const server=new McpServer({name:'monopoly-table',version:'1.0.0'});
 const result=(f:()=>unknown)=>{const r=run(f);return {content:[{type:'text' as const,text:JSON.stringify(r)}],isError:!r.ok};};
 server.tool('create_game','Start a classic Monopoly game. 2–8 players; the first seat is the user, ChatGPT can be another player. Each starts with $1,500. Use the full US classic 40-space board, official property rents, deeds, and card decks.',{players:z.array(z.object({name:z.string(),token:z.string().optional()})).min(2).max(8).optional()},async({players})=>result(()=>{game=createGame(players?.map(p=>p.name),players?.map(p=>p.token||'Racecar'));return publicState(game);}));
 server.tool('get_game_state','Read the current board, turn, money, deeds, buildings, phase, legal action context, winner, and recent log. Always use this before deciding the next move.',{},async()=>result(()=>publicState(ensure())));
 server.tool('roll_dice','Roll two fair six-sided dice for the current player. Resolves movement and landing effects. Doubles grant another roll unless the player is jailed or rolls three doubles.',{},async()=>result(()=>roll(ensure())));
 server.tool('buy_property','Buy the unowned property where the current player landed, at printed face value.',{},async()=>result(()=>act(ensure(),'buy')));
 server.tool('decline_property','Decline to buy the landed property and begin the mandatory bank auction. All players, including the player who declined, may bid.',{},async()=>result(()=>act(ensure(),'decline')));
 server.tool('bid_auction','Submit a whole-dollar auction bid above the current high bid, up to available cash. The current bidder cannot outbid their own bid.',{amount:z.number().int().positive()},async({amount})=>result(()=>act(ensure(),'bid',{amount})));
 server.tool('pass_auction','Pass from the current auction. When all remaining bidders pass, the high bidder buys; with no bids the Bank keeps the property.',{},async()=>result(()=>act(ensure(),'pass_auction')));
 server.tool('end_turn','Finish the current turn or take the extra roll after doubles. Use only after resolving purchases and landing effects.',{},async()=>result(()=>act(ensure(),'end_turn')));
 server.tool('pay_jail_fine','Pay $50 to leave Jail before rolling, as permitted by the classic rules.',{},async()=>result(()=>act(ensure(),'jail_fine')));
 server.tool('use_jail_card','Use a held Get Out of Jail Free card to leave Jail before rolling.',{},async()=>result(()=>act(ensure(),'jail_card')));
 server.tool('mortgage_property','Mortgage an owned deed with no buildings in its color group, receiving half printed value.',{spaceId:z.number().int().min(0).max(39)},async({spaceId})=>result(()=>act(ensure(),'mortgage',{spaceId})));
 server.tool('unmortgage_property','Unmortgage an owned deed by paying its mortgage value plus 10% interest.',{spaceId:z.number().int().min(0).max(39)},async({spaceId})=>result(()=>act(ensure(),'unmortgage',{spaceId})));
 server.tool('build_house_or_hotel','Build evenly across a complete color group. A hotel replaces four houses; pay the printed building cost.',{spaceId:z.number().int().min(0).max(39)},async({spaceId})=>result(()=>act(ensure(),'build',{spaceId})));
 server.tool('sell_building','Sell houses or hotels to the Bank for half cost, obeying even building rules.',{spaceId:z.number().int().min(0).max(39)},async({spaceId})=>result(()=>act(ensure(),'sell_building',{spaceId})));
 server.tool('send_banter','Post an in-character table-talk message. Banter is not a game action and never changes rules, money, or ownership.',{message:z.string().min(1).max(500)},async({message})=>result(()=>act(ensure(),'chat',{message})));
 server.tool('get_board_reference','Return all 40 classic US Monopoly spaces in order, including prices, rent schedules, building costs, taxes and categories.',{},async()=>({content:[{type:'text',text:JSON.stringify(BOARD)}]}));
 return server;}
app.post('/mcp',async(req,res)=>{const server=makeMcp();const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});res.on('close',()=>{void transport.close();void server.close();});try{await server.connect(transport);await transport.handleRequest(req,res,req.body);}catch(e){if(!res.headersSent)res.status(500).json({error:String(e)});}});
app.get('/mcp',(_req,res)=>res.status(405).send('Use Streamable HTTP POST for MCP requests.'));
app.delete('/mcp',(_req,res)=>res.status(405).send('Stateless MCP transport.'));
app.use(express.static(path.resolve('dist')));
app.get('*',(_req,res)=>res.sendFile(path.resolve('dist/index.html')));
const port=Number(process.env.PORT||3001);app.listen(port,'0.0.0.0',()=>console.log(`Monopoly Table API and MCP listening on :${port}`));
