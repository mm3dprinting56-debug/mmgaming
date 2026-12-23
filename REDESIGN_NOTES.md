# MM Gaming Cafe: customer frontend redesign notes

## First run
    npm install
    npm run lint        # tsc --noEmit
    npm run build

The redesign was written without being compiled. Expect to fix a few type errors on the first run.

## What changed (everything else is untouched, including admin, services, utils, types, storage)
- index.html: adds the Big Shoulders Display font
- src/main.tsx: imports src/styles/arena.css
- src/App.tsx: wraps routes in MotionConfig (reducedMotion="user") and TransitionProvider
- src/layouts/CustomerLayout.tsx: header, live strip, footer
- src/pages/customer/HomePage.tsx, BookingPage.tsx, ConfirmationPage.tsx
- src/components/booking/ReceiptSheet.tsx: restyle only; hides unset contact placeholders
- New: src/components/arena/*, src/context/TransitionContext.tsx, src/data/gameMedia.ts, src/styles/arena.css
- New: public/media/games/*.mp4 and *.jpg (nine re-encoded game clips plus posters)

## Where things live
- Per-game video, atmosphere scene, highlights: src/data/gameMedia.ts (keyed by game id; names, descriptions, prices, stations come from the store)
- Racing transition (Book a slot): components/arena/RaceTransition.tsx, triggered through useBookTransition().goBook(url)
- Live countdown (real date and times only): components/arena/SessionCountdown.tsx

## Replacing the code-drawn car or excavator with generated video
Put the clip in public/media/ and swap the SVG in RaceTransition.tsx (RacingCar).

## Manual test checklist
1. Home: hero video, nav active states, mobile menu, Book your slot plays the car and lands on /book
2. Explore Games: hover and tap each game, showcase opens, Esc closes, Book this game prefills /book
3. Stations: Explore station filters games, Book now prefills station
4. Booking: all five steps, booked and disabled slots, duration switch-off, add a second session, validation messages, conflict between two tabs
5. Confirmation: ID shows and copies, countdown, print receipt
6. Admin: login, games, slots, bookings, reports, settings
7. Phone widths 360 and 390, reduced-motion on, DevTools console clean
