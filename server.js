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

app.post('/api/gmail', async (req, res) => {
  const { userApproved, code, redirectUri } = req.body || {};
  if (userApproved !== true) {
    return res.status(403).json({
      ok: false,
      error: "Autorisation utilisateur requise pour lire les mails."
    });
  }

  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
console.log('DEBUG GMAIL:', { hasId: Boolean(clientId), hasSecret: Boolean(clientSecret), hasRefresh: Boolean(refreshToken) });

    if (!clientId || !clientSecret) {
      return res.status(500).json({
        ok: false,
        error: "Identifiants OAuth Google manquants sur le serveur."
      });
    }

    const effectiveRedirectUri =
      redirectUri || process.env.GOOGLE_REDIRECT_URI || 'postmessage';

    // 1. Récupération d'un access_token (via refresh_token ou code OAuth)
    let accessToken = null;

    if (refreshToken) {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token'
        })
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok) {
        return res.status(401).json({
          ok: false,
          error: tokenData.error_description || tokenData.error || "Échec du rafraîchissement du token Google."
        });
      }
      accessToken = tokenData.access_token;
    } else if (code) {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: effectiveRedirectUri,
          grant_type: 'authorization_code'
        })
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok) {
        return res.status(401).json({
          ok: false,
          error: tokenData.error_description || tokenData.error || "Échec de l'échange du code OAuth."
        });
      }
      accessToken = tokenData.access_token;
    } else {
      return res.status(400).json({
        ok: false,
        error: "Aucun code OAuth ou GOOGLE_REFRESH_TOKEN configuré côté serveur."
      });
    }

    // 2. Liste des 5 derniers messages (lecture seule)
    const listRes = await fetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const listData = await listRes.json();
    if (!listRes.ok) {
      return res.status(listRes.status).json({
        ok: false,
        error: listData.error?.message || "Erreur lors de la lecture de la boîte Gmail."
      });
    }

    const messageIds = (listData.messages || []).map((m) => m.id);

    // 3. Récupération des en-têtes essentiels de chaque message
    const messages = await Promise.all(
      messageIds.map(async (id) => {
        const msgRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        const msg = await msgRes.json();
        const headers = msg.payload?.headers || [];
        const getHeader = (name) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

        return {
          id: msg.id,
          subject: getHeader('Subject') || '(Sans objet)',
          from: getHeader('From'),
          date: getHeader('Date'),
          snippet: msg.snippet || ''
        };
      })
    );

    return res.json({
      ok: true,
      mode: 'gmail_readonly',
      messages
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: "Erreur réseau ou serveur lors de l'appel à l'API Gmail."
    });
  }
});


app.listen(PORT, () => {
  console.log(`Olivier prêt sur http://localhost:${PORT}/olivier.html`);
});
