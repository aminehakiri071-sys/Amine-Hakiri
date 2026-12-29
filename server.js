require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/status", (req, res) => {
  res.json({
    ok: true,
    assistant: "Olivier",
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY)
  });
});

app.post("/api/ai", async (req, res) => {
  const { prompt, rules } = req.body || {};
  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "Prompt manquant." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "GEMINI_API_KEY non configurée sur le serveur."
    });
  }

  const systemInstruction = [
    "Tu es Olivier, un assistant personnel clair, direct et sécurisé.",
    rules ? `Règles utilisateur : ${rules}` : ""
  ]
    .filter(Boolean)
    .join("\n");

    try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }]
        })
      }
    );


    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Erreur Gemini API."
      });
    }

    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text)
        .filter(Boolean)
        .join("\n") || "Réponse vide.";

    return res.json({ reply });
  } catch (err) {
    return res.status(500).json({ error: "Erreur réseau vers Gemini." });
  }
});

app.post("/api/gmail", (req, res) => {
  const { userApproved } = req.body || {};
  if (userApproved !== true) {
    return res.status(403).json({
      ok: false,
      error: "Autorisation utilisateur requise pour lire les mails."
    });
  }

  return res.json({
    ok: true,
    mode: "demo_read_only",
    summary: [
      "1. Aucun mail réel connecté (mode démo sécurisé).",
      "2. Lecture seule uniquement, aucun envoi ou suppression.",
      "3. Ajoute l'OAuth Gmail côté serveur quand tu seras prêt."
    ]
  });
});

app.listen(PORT, () => {
  console.log(`Olivier prêt sur http://localhost:${PORT}/olivier.html`);
});
