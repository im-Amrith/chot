# Devpost text

Copy each section into the matching box. Only the video link is left to fill in.

## Name

Chốt!

## Tagline

Two market stalls. One impossible tourist. The best English closes the deal.

## Links

- Live game: https://chot-production.up.railway.app
- Video: [FILL IN: video URL]
- Code: https://github.com/im-Amrith/chot
- Pitch deck: `submission/Chot-pitch-deck.pdf`

## Inspiration

Most speaking practice is polite and lonely. You repeat a sentence to an app, it says "Good job!", and nothing was ever at stake.

A market is the opposite. At Bến Thành Market in Ho Chi Minh City, a sentence either sells the hat or it doesn't, and the stall next door is listening. We wanted speaking practice to feel like that: loud, quick, a bit silly, and with somebody to beat.

"Chốt!" is what you shout in Vietnamese when a deal is closed.

A language is hardest at the exact moment it matters. Somebody is standing in front of you, waiting, and the sentence you practised a hundred times goes quiet in your throat. I wanted to build a place where that moment is safe: where you can get it wrong out loud, laugh with the person next to you, and still find the words before the tourist walks away.

That's why Walter is in the game. He says he is shopping for a box, but really he wants somebody to listen to him talk about Kevin. You don't win him over with perfect English. You win him over by being patient and kind in it.

## What it does

Chốt! is a voice party game for two. Each player runs a stall, both stalls sell the same item, and one AI tourist plays them off against each other.

- **Max** is a backpacker who counts every price in bowls of phở.
- **Walter** needs a box for nine hundred photographs of his late cat, Kevin.
- **Bella** wants everything free, for exposure to her 312 followers.

You hold a key and sell, out loud, in English. The tourist answers in character, and often uses your rival's price against you. Clear, polite, persuasive sentences push up your interest meter. When you think the tourist is ready, you shout **Chốt!** to close the deal. If you were wrong, you lose interest points. Once a round, you can also **Chen ngang!** and cut in on your rival's turn.

After each round, both players see:

- their best sentence, word for word
- up to two better versions, with the reason in Vietnamese
- scores for clear, polite and persuasive

Then comes our favourite part. Say one of the better versions out loud and you earn a $1 bonus. That dollar can decide the match, so there is a selfish reason to practise the improved sentence.

You can play on one laptop, or on two with live voice through Agora.

We score the words, never the accent. The jokes come from the tourists' personalities, never from anybody's English.

## How we built it

- **Client:** React and TypeScript, built with Vite. All characters and scenes are original SVG, and every sound effect is generated in code.
- **Server:** Node, Express and WebSockets. It owns all the game state, so two laptops always see the same game.
- **Speech:** the browser's speech recognition turns each pitch into text, and the browser's speech synthesis gives the tourists their voices.
- **AI tourist:** gpt-oss-120b on Groq. One request per pitch returns the reply, an emotion, the scores and a better sentence.
- **Rules:** plain functions with unit tests.

The AI scores a sentence, but it never decides a sale. The server does the maths, and the model is never told the tourist's hidden budget, so nobody can talk it into revealing the number.

We built it with Claude Code. The full list of tools is in `CREDITS.md`.

## How we use Agora

When you play on two laptops, the players hear each other through Agora's Web SDK. That matters more here than in most games: hearing your rival undercut you is the game.

- Our server signs a short-lived token for each player. The App Certificate never leaves the server.
- Each match gets its own hard-to-guess channel, so knowing the 4-letter room code isn't enough to listen in.
- The rival's voice is turned down while the tourist talks and while you pitch, so the microphone picks up you and not them.
- If the connection drops, the game carries on, says so, and keeps trying to reconnect.

We also built an experiment on a separate branch, `agora-agent-voice`, where an Agora Conversational AI agent joins the channel and speaks the tourist's lines. Our server still writes every word, and the agent only reads it out. It works in our automated tests, but the tourist takes about 2 to 5 seconds to start talking. In a comedy game that pause kills the joke, so the main version uses browser voices.

## Challenges we ran into

- **A game that hears itself.** The tourist talks through the speakers while the game wants to listen. Turns are strict: no microphone opens until the tourist has finished, on both laptops.
- **An AI that made up prices.** The tourist would quote offers nobody had made. Now the server checks every dollar amount in a reply against the real offers, and asks again if one is invented.
- **Demos that go wrong.** We spent a whole stage trying to break the game: mashed keys, silence, blocked microphones, a refresh mid-round, a dead AI. If the AI fails or takes longer than 8 seconds, a scripted in-character reply takes over and the round goes on.

- **The stall that couldn't speak.** The first time I played a full round, Stall A made its pitch and then Stall B held the key and nothing happened. The microphone never came back, so B never got a turn. It was only a bug, but it stung: a game about giving people a voice had left one player standing there in silence. Fixing that mattered more to me than any feature.

## Accomplishments that we're proud of

- A round is short and ends with a big red CHỐT! stamp.
- The feedback is part of the game: you can read, hear and say a better sentence, and there is a dollar in it.
- It all runs without any keys, against scripted tourists, so anyone can try the code.
- 155 automated tests cover the rules, the server and the failure cases.

## What we learned

- Let the AI be funny and let ordinary code be fair. Keeping those apart made both easier.
- For comedy, a quick reply beats a fancier voice.
- A rule written down is not a rule tested. Trying to break our own game found more than reading the code did.

- Kindness is a language skill. We score politeness next to clarity and persuasion, and building Walter made it obvious why. People may forget your grammar, but they remember whether you listened.

## What's next

- Play it with real learners, and fix what confuses them.
- Have a native Vietnamese speaker check all Vietnamese text, and find a way to check the explanations the AI writes.
- More places than a market: a hotel desk, a restaurant, a tour office.
- A team version for hotels, tour companies and English centres.

## Business model

Free for learners. Hotels, tour companies and English centres pay per seat to train their staff, with tourists and items that match their work. The details and our assumptions are in the pitch deck. We have no customers yet.

## Built with

agora, agora-rtc, react, typescript, vite, node.js, express, websocket, zod, groq, gpt-oss-120b, web-speech-api, svg, railway, claude-code
