# Monopoly Table

A shared-state Monopoly table with a React board and MCP Streamable HTTP server. The front-end and MCP server are hosted together on Railway. Each game has a UUID; the browser uses `/?gameId=<UUID>` to open that exact session, and MCP tools take the same `gameId` returned by `create_game`. The board polls for moves made through MCP. Table conversation takes place in the ChatGPT thread.

## Run it

```sh
npm install
npm run server      # API + MCP at http://localhost:3001
npm run dev         # React board at http://localhost:5173
```

For a single-origin deployment, run `npm run build` and then `npm start`. The server serves the built board at `/` and MCP at `/mcp`. The current deployment is [monopoly-table-production.up.railway.app](https://monopoly-table-production.up.railway.app); its MCP URL is `https://monopoly-table-production.up.railway.app/mcp`.

Game sessions are stored in memory on the server, so a server restart clears them. The service has no authentication; anyone with a game UUID can read and change that session. Add persistent storage, authentication, and turn authorization before using it for untrusted or long-running games.

## MCP tools

`create_game`, `get_game_link`, `get_game_state`, `get_board_reference`, `roll_dice`, `buy_property`, `decline_property`, `bid_auction`, `pass_auction`, `end_turn`, `pay_jail_fine`, `use_jail_card`, `mortgage_property`, `unmortgage_property`, `build_house_or_hotel`, `sell_building`, `propose_trade`, `respond_to_trade`, `cancel_trade`, `pay_debt`, `declare_bankruptcy`. Auction bids and passes take the acting player ID; debt and trade tools also identify the acting player.

The `get_game_state` tool also advertises an MCP Apps summary with a user-triggered “Take your turn, Chat” button. Refresh the custom app in ChatGPT after updating its tools; actual rendering and message behavior depend on host support.

## Rules covered and remaining work

The current engine includes the 40-space US board, $1,500 starting cash, standard deed prices and rents, color groups, railroad and utility rents, taxes, Chance and Community Chest movement/effects, GO, jail, doubles, auctions, mortgages and interest, and evenly built houses/hotels with the standard 32-house and 12-hotel Bank supply. Free Parking has no jackpot and landing on GO pays nothing extra; passing GO pays $200.

The game supports player trades, debt decisions, bankruptcy settlements and deed auctions, and held Get Out of Jail Free cards return to their original decks. The browser controls the first seat and waits for other seats except when the first seat has an auction, debt, or trade decision. Player IDs identify decisions but are not authentication. The implementation auctions scarce houses and hotels when more eligible players are identified than pieces remain; it does not collect simultaneous building requests, so that shortage procedure is an approximation of the physical rulebook. The physical rulebook for the edition you want to emulate remains the final authority.
