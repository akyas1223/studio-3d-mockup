const http = require("http");

const HERMES_URL = "http://localhost:8642/v1/chat/completions";
const HERMES_KEY = "rahasia123"; // samakan dengan API_SERVER_KEY di ~/.hermes/.env

http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  if (req.method === "POST" && req.url === "/api/hermes") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const { messages } = JSON.parse(body);

    try {
      const r = await fetch(HERMES_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${HERMES_KEY}`
        },
        body: JSON.stringify({ model: "hermes-agent", messages })
      });
      const data = await r.json();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ reply: data.choices?.[0]?.message?.content || "" }));
    } catch (e) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ reply: "", error: "Hermes tidak terhubung" }));
    }
    return;
  }
  res.writeHead(404); res.end();
}).listen(8787, () => console.log("Proxy jalan di http://localhost:8787"));
