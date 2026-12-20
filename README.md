# Paws & Care – AI Veterinary Clinic & Pet Store Platform

An AI-powered veterinary clinic and pet store management platform designed to streamline customer support, appointment assistance, email communication, and customer record management.

## Project Overview

Paws & Care combines a modern web interface, an AI-powered assistant, and an n8n-based Model Context Protocol (MCP) integration to provide a centralized platform for veterinary clinic operations.

## Key Features

- **AI Customer Assistant:** Handles customer queries and provides clinic-related assistance.
- **MCP Integration:** Connects the application with external tools through an n8n MCP server.
- **Email Management:** Supports email-related operations.
- **Appointment Management:** Integrates with Google Calendar tools.
- **Customer Records:** Supports customer data management through Google Sheets.
- **Web Search:** Uses Tavily for web search capabilities.
- **Dashboard:** Displays operational information and activity.
- **Activity Logs:** Tracks tool execution and assistant activities.
- **Dynamic Tool Interface:** Displays discovered MCP tools and their input forms.

## Technology Stack

- React
- TypeScript
- Node.js
- Express.js
- Vite
- Model Context Protocol (MCP)
- n8n
- Google Gemini API
- Google Calendar
- Google Sheets
- Tavily

## Architecture

The frontend communicates with the Express backend. The backend manages the AI assistant and connects to external services through an n8n MCP server.

## Run Locally

### Prerequisites
- Node.js
- npm
- n8n MCP server URL
- Gemini API key

### Installation

```bash
git clone https://github.com/Zoya-abbasi/Paws-and-Care-AI-Veterinary-Platform.git
cd Paws-and-Care-AI-Veterinary-Platform
npm install
```

### Environment Configuration

Create a `.env` file in the project root:

```env
GEMINI_API_KEY=your_gemini_api_key
MCP_SERVER_URL=your_n8n_mcp_server_url
MCP_TRANSPORT=auto
MCP_AUTH_TOKEN=
MCP_HEADER_NAME=Authorization
```

Add your actual API key and MCP configuration locally. Never commit `.env` or expose credentials publicly.

### Start the Application

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

## Security

- API credentials are stored in environment variables.
- Environment files are excluded from Git.
- Sensitive MCP operations require appropriate authorization.

## Developer

**Zoya Abbasi**

GitHub: https://github.com/Zoya-abbasi

---

*Paws & Care – AI-powered veterinary clinic and pet store management platform.*
