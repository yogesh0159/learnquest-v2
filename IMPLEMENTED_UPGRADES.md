# LearnQuest 3D Runner — Implemented upgrade checklist

## Core runner
- [x] Three.js perspective 3D game
- [x] 3-lane forward runway
- [x] auto-run
- [x] left/right lane changes
- [x] jump
- [x] slide/down
- [x] keyboard controls
- [x] swipe controls
- [x] on-screen mobile controls
- [x] pause/resume
- [x] mute/sound toggle

## Focus gameplay
- [x] one-hit collision game-over gameplay
- [x] jump logs
- [x] slide branches
- [x] lane-blocking boulders
- [x] broken-path/pit jumps
- [x] moving/swinging hazards on harder levels
- [x] two-lane blocking patterns
- [x] increasing speed
- [x] combo score
- [x] age-group speed tuning
- [x] checkpoint feedback at learning gates

## 3D visuals
- [x] dynamic perspective runway
- [x] shadows and lighting
- [x] fog/depth
- [x] procedural low-poly jungle trees
- [x] coconut grove visuals
- [x] river/water-side visuals
- [x] ruins/pillars
- [x] cave/mountain rocks
- [x] temple color themes
- [x] drifting leaf particles
- [x] stylized animated explorer
- [x] run animation
- [x] jump/slide pose changes
- [x] fox starter cosmetic
- [x] parrot pet cosmetic
- [x] jungle cape cosmetic
- [x] wooden sword cosmetic
- [x] 3D Jungle Guardian boss

## Missions and rewards
- [x] level-specific mission targets
- [x] coins
- [x] golden keys
- [x] shield pickup
- [x] coin magnet pickup
- [x] double-score/focus pickup
- [x] speed-rush pickup
- [x] 3-star completion system
- [x] XP + coin rewards
- [x] next-level unlock
- [x] replay support
- [x] best score/stars/accuracy/combo stored

## Learning integrated into gameplay
- [x] questions appear as three answer lanes
- [x] correct answer is guaranteed to be among three shuffled runner choices
- [x] backend validates answer; client never receives correct-index flag
- [x] wrong normal-level answer crashes the run unless shielded
- [x] boss learning battle uses Guardian HP and child lives
- [x] age-group-specific questions
- [x] Maths / English / GK gates
- [x] question activity written to parent analytics

## Reward shop integration
- [x] unlock rewards
- [x] equip rewards
- [x] one equipped item per slot
- [x] equipped loadout returned by child API
- [x] Guardian Shield power
- [x] Coin Magnet power
- [x] Focus Charm power
- [x] Parrot pet visible in runner
- [x] Cape visible in runner
- [x] Sword visible in runner
- [x] starter Forest Fox cosmetic automatically owned/equipped

## Database / backend
- [x] Railway MySQL support
- [x] automatic schema creation
- [x] SQLite fallback
- [x] automatic seed/upsert
- [x] game_runs table
- [x] game_run_answers table
- [x] level_run_stats table
- [x] child_equipped_rewards table
- [x] stale active run cleanup
- [x] crash logging
- [x] run completion validation
- [x] daily game minutes
- [x] streak updates
- [x] parent runner analytics

## Originality
This project uses runner mechanics inspired by the general endless-runner genre. All code, procedural geometry, level presentation, UI, characters and environment assets in this build are original LearnQuest implementations and do not include Temple Run art/assets/branding.


## World 2 — Maths Kingdom (2026-08-30)
- [x] Maths Kingdom activated as the second playable world
- [x] Unlock requires completion of Jungle Level 10
- [x] Cross-world progression unlocks Maths Kingdom Level 1 automatically
- [x] Existing Jungle graduates are reconciled automatically during seed/startup
- [x] 10 new Maths Kingdom levels
- [x] Castle Gate, Number Market, Fraction Bridge, Shape Courtyard
- [x] Multiplication Tower, Division Dungeon, Clockwork Hall
- [x] Geometry Garden, Royal Equation Hall, Dragon Tower
- [x] Procedural 3D castle environment
- [x] Royal barrel, portcullis, knight shield, moat gap and swinging mace hazards
- [x] Royal seal mission collectibles
- [x] Maths learning gates integrated into all 10 levels
- [x] Number Dragon boss with 6 HP and 8 learning gates
- [x] 18 new Maths questions across ages 4-6, 7-9 and 10-12
- [x] Royal Cape reward
- [x] Baby Dragon pet reward
- [x] Crystal Sword reward
- [x] Dashboard shows per-world unlock state and completion progress
- [x] Jungle boss result links directly into the newly unlocked Maths Kingdom
- [x] Backend remains schema-compatible with the existing Railway MySQL database

## Game upgrade (December 2026)

- **Faster start:** 3D models 54.9 MB -> 26.8 MB, same triangles and textures (`tools/asset-pipeline/slim.mjs`). First load: boy 34 -> 15 MB, girl 55 -> 21 MB.
- **Answers in the question banner** in lane order, with lane colours and shapes; the lane the runner is in is marked.
- **Practice box** (`practice.js`): a wrong question comes back on later boards and in later runs until it was answered right twice.
- **Daily goals** (`daily-goals.js`): three goals a day, bonus coins, days in a row. English, Hindi, Marathi.
- **Jungle Run is saved to the family account** (`progress-sync.js`, `POST /api/game/jungle-run`, tables `jungle_runs` and `jungle_subject_stats`, created automatically at server start). Runs played offline are sent later. No XP or shop coins: the numbers come from the device.
- **Controls:** a swipe acts while the finger is still moving; a jump pressed just before landing is kept.
- **Parent dashboard:** Jungle Run card, Child ID, and "this week" now means the last 7 calendar days.
- **Child login:** children tap their picture on a device they used before; the PIN is still asked.
- **Fixed:** gaps between road tiles, sunken trees in the level runner, menu bar covering the page header on phones, Log Out off the screen, unreadable title in the level runner, names and task titles shown as plain text.
- **CI** also runs the game, native, platform and offline-list tests.

### For every age (December 2026)

- **Age groups** (`age-groups.js`): 4-6, 7-9, 10-12, 13-17, 18-59, 60+. Each has its own speed, obstacles, subjects, question level, reading time and text size. 7-9 is the game as it was before. A signed-in child gets the group of the age in the profile once.
- **Eight more subjects in English, Hindi and Marathi** (`question-more.js`): counting, big and small, money, time, percent, everyday planning, life and safety, rights and everyday India. One line adds a question to a bank.
- **Coach** (`coach.js`): talks in the style of the age group, asks how the run felt and changes the difficulty. Fixed sentences, no AI, nothing leaves the device.
- **Family match** (`family-match.js`, `family-ui.js`): 2-4 players on one phone, same track, questions of the own age. Not saved to any account.
- **Challenge a friend:** a link with the track number and the score only.
- **Calm walk and practice run:** no obstacles, no hearts, 10 questions (or the ones that went wrong).
- **Logs and arches** over all three lanes from 10 years on.

### Science and technology (December 2026)

- **Compulsory from 7 to 17:** `must` in `age-groups.js`. Questions 2, 5, 8 ... of a run belong to science and technology in turn; they cannot be switched off in Settings.
- **88 questions that help in real life** in English, Hindi and Marathi, each with a tip (`question-science.js`): first aid and health, phone and money safety, home, consumer rights. Rule: no trivia.
- **Life tips** (`fact-cards.js`): a right answer unlocks its fact in an album. **Science lab:** a run without obstacles, only these subjects.
- **Everyday planning** instead of abstract puzzles: when to leave for the bus, next medicine time, electricity bill, fuel, mobile data, cheapest pack, recipe for more people.

## Security and launch (31 December 2026)
Overview and checklist: `SECURITY.md`. Attack tests: `backend/test/security.test.js` (SQLite, and MySQL/MariaDB with `LQ_TEST_MYSQL_URL`).
- **Fixed:** a prepared link with `?api=` could send logins to another server; developer pages with a demo password were reachable on the public server; a PIN could be guessed from changing addresses; a login stayed valid after a password change or deletion; two requests at the same moment could pay a reward twice.
- **New for families:** change password, new PIN, sign out everywhere, download my data, consent at sign-up, profiles from 4 to 99 years.
- **Pages:** only the project's own scripts run (fingerprints, also on GitHub Pages); fonts come from our own server; Share and Feedback buttons; a photo for shared links.
- **Pipeline:** exact package versions, pinned GitHub actions, `npm audit`, CodeQL, Dependabot; the server does not run as administrator.

## 2 January 2027: new name GyanRun, coach Gyani, Real Life Hacks pages

- The game is called **GyanRun** (Hindi/Marathi: ज्ञानरन). Before: LearnQuest Jungle Run. Unchanged on purpose: the repository and web address (`learnquest-v2`), the storage keys (`learnquest.*`, so saved scores stay), the Android / desktop package name (`com.learnquest.junglerun`) and the database.
- The coach who runs behind the player is **Gyani**. 50 right answers in all runs together give the player the title "Gyani".
- **Real Life Hacks**: `frontend/tips/<en|hi|mr>/`, 8 topics in 3 languages, built from the questions of the game (`npm run tips:build`, texts in `scripts/tips-content.mjs`), with share buttons, `sitemap.xml` and `robots.txt`.
- The address for search engines stands in `scripts/site.mjs`. New domain: change that line and the addresses in `index.html` and `jungle-local-preview.html`, then `npm run tips:build && npm run pwa:build`; `npm run tips:check` finds what was forgotten.
- New Play Store texts and pictures in `mobile/store-listing/`.
