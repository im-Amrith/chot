# Credits

Every third-party library, API, asset and AI tool used in Chốt!

## AI tools

| Tool | Used for |
|---|---|
| Claude Code (Anthropic) | Writing code, tests and documentation, drawing the art in code, and making the pitch deck and submission texts |
| gpt-oss-120b (OpenAI, Apache-2.0), served by Groq | Playing the tourists: replies, scores and tips during the game |

## Libraries

| Library | Licence | Used for |
|---|---|---|
| React, React DOM | MIT | User interface |
| Fontsource packages for the two fonts below | OFL-1.1 | Serving the fonts from our own site |
| Express | MIT | Web server |
| ws | MIT | WebSocket server |
| agora-rtc-sdk-ng (Agora RTC Web SDK) | MIT | Live voice between two laptops |
| agora-token | ISC | Signing short-lived voice tokens on the server |
| zod | MIT | Checking messages from clients and answers from the AI |
| Vite, @vitejs/plugin-react | MIT | Client dev server, client and server builds |
| TypeScript | Apache-2.0 | Type checking |
| Vitest | MIT | Tests |
| tsx | MIT | Running the server in development |
| Node.js, official Docker image `node:26-slim` | MIT | Running the server |
| concurrently | MIT | Starting client and server together |
| @types/* (DefinitelyTyped) | MIT | Type definitions |

## APIs and services

| Service | Used for |
|---|---|
| Agora RTC | Carries the players' live voices in two-device games. The SDK also sends connection statistics to Agora |
| Railway | Host chosen for the public version |
| GitHub | Code hosting |
| Groq API | Running the AI model. Receives the text of each pitch, not the audio |
| Web Audio and Media Capture APIs | Sound effects and the microphone level bars, both on the player's own device |
| Web Speech API, speech recognition | Player speech to text. The browser may send audio to its maker (Google for Chrome, Microsoft for Edge) |
| Web Speech API, speech synthesis | Tourist voices, using voices from the browser or operating system |

## Art, sound and fonts

| Asset | Licence | Used for or made with |
|---|---|---|
| Bungee, by David Jonathan Ross | OFL-1.1 | Game name, signs and prices |
| Be Vietnam Pro | OFL-1.1 | Subtitles and all other text |
| Tourists, stalls, items, scale and market scene | Original | SVG drawn in code with Claude Code |
| All sound effects | Original | Generated in code with Web Audio, no sound files |
| Screenshots and pitch deck | Original | Taken from the game, laid out in HTML with the two fonts above |

## Tools used outside the app

| Tool | Licence | Used for |
|---|---|---|
| Playwright | Apache-2.0 | Testing in a real browser, taking screenshots and printing the deck to PDF |
| Google Chrome | Proprietary, free | Running those tests |
| Kokoro and kokoro-onnx | Apache-2.0 (model), MIT (code) | Reference voices for the demo video |
| Chatterbox Turbo, by Resemble AI | MIT | Synthetic voices in the demo video |
| three.js | MIT | The 3D laptops in the demo video |
| FFmpeg | LGPL/GPL | Editing the videos |
| Claude | Proprietary | Making the demo and how-to-play videos, including the original music |
| Docker | Apache-2.0 (Docker Engine) | Building and testing the container |

The figures in the pitch deck are from EF, Vietnam's Government News, Nhan Dan, Agora and Groq. Links are in [submission/PITCH.md](submission/PITCH.md).
