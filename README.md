# Twiggy Genie: order food from any AI assistant, over MCP

## Overview
* In 2026 India's food apps opened their platforms to AI assistants: users order from Claude, ChatGPT or Gemini, and the app exposes its catalogue, cart and orders as MCP tools. 


## Dependencies
* `npm install dotenv nodemon`
* `npm install csv-parse`
* `npm install bcrypt` 
  - `npm install-scripts ls`
  - `npm install-scripts approve bcrypt`
  - `npm rebuild bcrypt`



## Key-Decisions and Assumptions
* The newly created authToken remains valid for a period of 6 hours
* A delivery vehicle travels at an average speed of 0.4 km/minute. *(24 km/hr)*

- A cart can contain dishes from only one restaurant.
- Dietary and allergen restrictions are checked against the database.
- Adding an existing dish updates its quantity.
- Quantity must be between 1 and 25.