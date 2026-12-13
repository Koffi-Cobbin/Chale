/** Local stand-in for the Graph API. Records POSTs; GET /sent returns them; DELETE /sent clears. */
import { createServer } from "node:http";
const sent: unknown[] = [];
createServer((req, res) => {
  if (req.url === "/sent") {
    if (req.method === "DELETE") sent.length = 0;
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify(sent));
  }
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => {
    sent.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(b || "{}") });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ messages: [{ id: "wamid.mock" }] }));
  });
}).listen(4010, () => console.log("mock graph on :4010"));
