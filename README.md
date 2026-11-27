# Kinetype

**Live: [kinetype-by-imon.vercel.app](https://kinetype-by-imon.vercel.app)**

Animated type for posts and title cards. Type a line, pick a motion, a size and your colours, and
export a video for Reels, TikTok or YouTube. A mini SaaS-style project: a landing page where every
example is live, and an editor with templates, saved projects and video export.

## How it works

- **One engine, every frame.** `src/engine.ts` lays the text out on a canvas and draws it as a pure
  function of time, so the preview, the scrubber, the PNG and the exported video all show the same frames.
- **Six motions**: Rise, Wave, Stretch, Drop, Split and Typewriter. Wave and Stretch animate the variable
  font's weight; every motion finishes inside its loop, so a looped video never jumps (tested).
- **Layout** fits the widest line inside the frame and refits for 9:16, 1:1 and 16:9. Words wrapped in
  `*asterisks*` take the accent colour.
- **Export** records one loop at full HD with `canvas.captureStream` and `MediaRecorder`: MP4 where the
  browser supports it, WebM otherwise. Nothing is uploaded.
- **Projects** and the current draft are kept in the browser.

## Run it

```bash
npm install
npm run dev     # local app
npm test        # 13 tests: text, layout, easing, motion timing and clean loops
npm run build
```

Built with TypeScript, Vite, Canvas and MediaRecorder. Fonts: Bricolage Grotesque, Archivo, Fraunces and
Big Shoulders Display from Google Fonts.
