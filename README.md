# Monopoly Table

A shared-state Monopoly table with a React board and MCP Streamable HTTP server. The front-end and MCP server are hosted together on Railway. Each game has a UUID; the browser uses `/?gameId=<UUID>` to open that exact session, and MCP tools take the same `gameId` returned by `create_game`. The board polls for moves made through MCP. Table talk is stored separately from actions, so banter never changes the game state.

## Run it

```sh
npm install
npm run server      # API + MCP at http://localhost:3001
npm run dev         # React board at http://localhost:5173
```

For a single-origin deployment, run `npm run build` and then `npm start`. The server serves the built board at `/` and MCP at `/mcp`. The current deployment is [monopoly-table-production.up.railway.app](https://monopoly-table-production.up.railway.app); its MCP URL is `https://monopoly-table-production.up.railway.app/mcp`.

Game sessions are stored in memory on the server, so a server restart clears them. The service has no authentication; anyone with a game UUID can read and change that session. Add persistent storage, authentication, and turn authorization before using it for untrusted or long-running games.

## MCP tools

`create_game`, `get_game_state`, `get_board_reference`, `roll_dice`, `buy_property`, `decline_property`, `bid_auction`, `pass_auction`, `end_turn`, `pay_jail_fine`, `use_jail_card`, `mortgage_property`, `unmortgage_property`, `build_house_or_hotel`, `sell_building`, and `send_banter`.

## Rules covered and remaining work

The current engine includes the 40-space US board, $1,500 starting cash, standard deed prices and rents, color groups, railroad and utility rents, taxes, Chance and Community Chest movement/effects, GO, jail, doubles, auctions, mortgages and interest, and evenly built houses/hotels with the standard 32-house and 12-hotel Bank supply. Free Parking has no jackpot and landing on GO pays nothing extra; passing GO pays $200.

This is a playable rules-focused prototype, not yet a complete implementation of every rule in the original rulebook. Property trades, debt liquidation and bankruptcy settlement, property trades, debt liquidation and bankruptcy settlement, returning Get Out of Jail Free cards to their correct decks, and some card-deck edge cases still need implementation. The physical rulebook for the edition you want to emulate should be the final authority.
