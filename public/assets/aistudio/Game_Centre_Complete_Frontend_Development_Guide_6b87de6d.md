# Game Centre Booking Website
## Complete Frontend Development Guide

**Beginner-friendly project specification · Architecture · Workflows · Booking examples · Build and test plan**

- **Technology:** React + JavaScript + CSS + Vite
- **Scope:** Frontend first; backend integration later
- **Design:** GTA 6 / Vice City-inspired cinematic **2D** design based on the supplied customer and admin reference images. **No 3D UI effects.**

This Markdown file contains the complete text extracted from the 25-page frontend guide. Use it as the implementation specification when building the project in Google Flow AI. Attach the customer website and admin dashboard reference images separately so the visual design can be followed accurately.

---

GAME CENTRE
                           BOOKING WEBSITE
                                Complete Frontend Development Guide




    Beginner-friendly project specification • Architecture • Workflows • Booking examples • Build
                                                & test plan




                            Technology: React + JavaScript + CSS + Vite



                           Scope: Frontend first • Backend integration later



This document is the single implementation guide for an AI coding agent or developer who must build the
frontend from an empty project folder. Read it from beginning to end before coding.

---

How to use this guide
 This guide explains the project in plain language. A developer who has never seen the project should be able to
 understand what the website does, what screens are needed, how bookings work, and how to build and test the frontend.
 ●      Functional requirements: this document defines what the website must do.
 ●      Visual reference: use the two supplied reference images as the appearance guide: the Customer Website image and
         the Admin Dashboard image.
 ●      Frontend boundary: build a working browser-based prototype now. Do not pretend that a frontend-only demo provides
         secure multi-device booking or real Bluetooth printing.
 ●      Build order: follow the architecture and implementation phases. Do not jump straight to styling before booking rules are
         understood.

 Project goal
 Build a Game Centre Booking Website where customers can view four gaming stations, choose games and time slots,
 book one or more sessions, and receive a booking reference. A separate Admin Dashboard lets staff manage games,
 posters, prices, slots and bookings.

 Important project decisions
     Decision                        Confirmed requirement

     Frontend stack                  React + JavaScript + CSS + Vite. Use HTML concepts through React JSX.

     Backend                         Not part of this phase. Prepare clean data/service boundaries for later integration.

     Persistence                     Use localStorage for the demo so data survives refresh in the same browser.

     Booking duration                30-minute minimum blocks.

     Booking status                  A successful booking is Confirmed immediately. Admin may later mark Completed or Cancelled.

     Payment                         No payment gateway or online payment feature has been requested. Do not invent one.

     Design direction                GTA 6 / Vice City-inspired cinematic 2D design based on the supplied reference images. No 3D UI
                                     effects.


 Contents
 ●      1. Project concept and users
 ●      2. Gaming stations, games and poster rules
 ●      3. Technology stack and architecture
 ●      4. Pages, components and folder structure
 ●      5. Customer booking workflow
 ●      6. Single-session and multi-session booking examples
 ●      7. Booking rules, conflict prevention and pricing
 ●      8. Admin workflows and management features
 ●      9. Data model and localStorage
 ●      10. Visual design system and responsive behaviour
 ●      11. Validation, error handling and accessibility
 ●      12. Development phases, testing and acceptance checklist
 ●      13. Frontend limitations and later backend integration
 ●      14. Instructions for the AI coding agent

---

## 1. Project concept and users

 The website has two separate areas. Customers use the public website to make bookings. Staff use a separate Admin
 Dashboard to manage the game centre. The customer navigation must not contain admin dashboard controls. An Admin
 Login entry may open the separate login page, as shown in the reference image.

 Customer
 ●      Can view stations, available games, posters and prices.
 ●      Can choose one or more sessions and select 30-minute time blocks.
 ●      Must enter their name and mobile number.
 ●      Must accept the booking disclaimer before confirming.
 ●      Receives one unique Booking ID for the checkout. Each selected session remains separately identifiable inside that
         booking.

 Admin / Staff
 ●      Logs in through a separate admin login page.
 ●      Can add, edit, enable or disable games.
 ●      Can add, replace, remove and reorder game posters.
 ●      Can manage station slots and availability.
 ●      Can see bookings, update statuses and release a booked slot after confirmation.
 ●      Can view daily booking and revenue summaries.
 ●      Can configure prices and printing preferences.

 Core terms in simple words
     Term                         Meaning

     Station / Screen             A physical gaming setup that can run only one game session at a time.

     Game                         A title available on a station, such as GTA 6 or Forza Horizon.

     Slot / Time block            A 30-minute unit that a customer can reserve.

     Session                      One continuous booking for one station and game over a selected time range.

     Booking                      The customer's complete checkout. It can contain one or multiple sessions.

     Booking ID                   A unique reference for the complete booking.

     No-show                      A customer who does not arrive for their booked session.

---

## 2. Gaming stations, games and poster rules

 There are exactly four physical gaming stations. Games listed under the same station share that one physical screen.
 This is important because two different games on the same station cannot be booked for overlapping times.

     Station                 Available game(s)                                 Poster rule

     Screen 1 – PS5          GTA 6 only                                        Show 3 GTA 6 posters in an automatic carousel.

     Screen 2 – PS4          GTA 5; God of War 3; Spider-Man 3; WWE 2025       Each game has one poster. Do not create a 3-poster
                                                                               carousel for each PS4 game.

     Screen 3 – System       Forza Horizon; Euro Truck Simulator 2; Assetto    Each game has one poster.
                             Corsa

     Screen 4 – JCB Sand     JCB Sand Game only                                Show 3 JCB Sand posters in an automatic carousel.


 Station availability rules
 ●     PS5 is its own station and can run at the same time as PS4, System or JCB Sand.
 ●     PS4 games share one PS4 station. Only one PS4 game can be booked at a time.
 ●     System games share one System station. Only one System game can be booked at a time.
 ●     JCB Sand is its own station and can run at the same time as the other stations.
 ●     A game being different does not make it a different physical station. Conflict checks must use the station ID, not only the
        game ID.

 Suggested initial data
 Create station records for PS5, PS4, System and JCB Sand. Create game records linked to those station records. Do not
 hard-code the booking logic separately for each title; use shared station and game data so Admin can edit the catalogue
 later.

 Game management must support
 ●     Add a game with its name, station, description (optional), price per 30 minutes, enabled/disabled state and poster
        information.
 ●     Edit the game details and price.
 ●     Enable or disable a game without deleting its booking history.
 ●     Add, replace, remove and reorder posters where the station's poster rule allows it.
 ●     If a game is disabled, it must not be offered for new customer bookings. Existing booking records must remain visible.

---

## 3. Technology stack

     Technology                       Why it is used                                                                       Is it required?

     HTML concepts / JSX              Defines the page structure inside React components.                                  Yes, through JSX.

     CSS                              Controls layout, colours, typography, posters, responsive design and visual          Yes.
                                      effects.

     JavaScript                       Implements booking rules, calculations, validation and interactions.                 Yes.

     React                            Builds reusable UI components and updates the screen when data changes.              Yes.

     Vite                             Creates the React project, runs the local development server and builds              Yes.
                                      production files.


 Do not add unnecessary tools
 Do not add TypeScript, Redux, a backend framework, a database, a payment gateway or a large UI component
 library in this phase. Add a small library only if a real requirement cannot be handled cleanly with the chosen
 stack. Keep dependencies minimal.

 What each part does
 ●      React: splits the website into reusable pieces such as Header, GameCard, SlotPicker, BookingSummary and
         AdminSidebar.
 ●      JavaScript: checks whether a slot is free, calculates prices, creates booking IDs and validates form input.
 ●      CSS: makes the website look like the approved GTA-inspired reference images and fit different screen sizes.
 ●      Vite: runs the project during development and creates the final build.

### 3.1 High-level frontend architecture



                       Customer pages                                     Shared React UI                                 Admin pages

                      Browse • Select • Book                         Header • Cards • Forms • Slots                   Manage • Review • Report




                                                                   Booking & business logic

                                                                Availability • Conflicts • Price • Validation




                          localStorage                                   Data service layer                           Future backend API

                  Demo persistence in this browser                   Read / write / update functions            Later phase only – not implemented now




 Explanation: pages display the interface. Shared components are reused across pages. Business logic makes decisions such as whether a
 station is available. A data service saves and reads demo data. In this phase that service uses localStorage. Later it can be replaced or
 connected to a real backend.

### 3.2 Data flow

 1          A customer opens the website and the app loads station, game, price and slot data.

---

2    The customer selects a station, game and start/end time.
 3    The booking logic checks the selected station against existing bookings.
 4    If available, the UI shows the selected session and calculates its price.
 5    The customer enters their name and mobile number and accepts the disclaimer.
 6    The app performs the conflict check again immediately before saving.
 7    The app creates a Booking ID, saves the booking and marks its time blocks as booked.
 8    The Admin Dashboard reads the same saved demo data and displays the new booking.

---

## 4. Pages and navigation

 Customer and Admin are separate layouts. They may share small visual components, but their navigation and access
 areas must remain separate.

     Area                Page / route                         Main purpose

     Customer            /                                    Home page with hero section, station/game cards, posters and booking
                                                              entry point.

     Customer            /book                                Choose station, game, date/time blocks, customer details and confirm.

     Customer            /booking/:bookingId                  Show booking confirmation, Booking ID and receipt details.

     Admin               /admin/login                         Separate admin login screen.

     Admin               /admin                               Dashboard overview and summary metrics.

     Admin               /admin/games                         Add/edit/enable/disable games and manage posters.

     Admin               /admin/slots                         Create, extend, disable and release station slots.

     Admin               /admin/bookings                      View bookings, search/filter and update statuses.

     Admin               /admin/reports                       Daily booking and revenue summaries.

     Admin               /admin/settings                      Business settings and default values.

     Admin               /admin/printing                      Printer status/preferences and receipt preview.


 Suggested folder structure
 Keep the structure understandable. Do not create folders for tools that are not used.
             src/ assets/ images/ backgrounds/ logos/ games/ components/ common/ customer/ admin/ booking/
             pages/ customer/ admin/ layouts/ data/ seedData.js services/ storageService.js bookingService.js
             catalogService.js utils/ dateTime.js priceCalculator.js bookingId.js validators.js styles/
             global.css variables.css App.jsx main.jsx index.html package.json vite.config.js


 Folder responsibilities
 ●     assets: local images, logo and game posters.
 ●     components: small reusable parts of pages.
 ●     pages: complete route-level screens.
 ●     layouts: customer and admin page shells.
 ●     data: initial demo stations, games and settings.
 ●     services: functions that load and save data.
 ●     utils: reusable calculations and validation helpers.
 ●     styles: shared CSS variables and global styling.

---

## 5. Customer website: complete workflow

 The customer journey should be simple. A customer must be able to understand which station they are choosing, which
 game is available, what times are free and how much the booking will cost.

### 5.1 Home page

 ●    Show the game centre logo and navigation for Home, PS5, PS4, System and JCB Sand.
 ●    Show an Admin Login entry that opens the separate Admin Login page.
 ●    Show a GTA-inspired hero area with a clear Book Your Slot action.
 ●    Show four station sections/cards with the correct games and poster behaviour.
 ●    Show the booking panel or a clear link to the booking page.
 ●    Show useful footer information such as support and booking information only when values are provided by the project
       owner.

### 5.2 Booking page

 1     Choose a station: PS5, PS4, System or JCB Sand.
 2     Choose a game that belongs to that station and is enabled.
 3     Choose the booking date if date selection is part of the operating schedule.
 4     Choose a start time and duration using 30-minute blocks.
 5     The UI displays available, selected, booked and disabled/unavailable states clearly.
 6     The customer can add another session to the same checkout, including a different station.
 7     Show a booking summary with station, game, date, start/end time, duration and price for every session.
 8     Ask for customer name and mobile number.
 9     Show the disclaimer: the customer agrees to play only the game they booked. Require explicit acknowledgement before
        confirmation.
 10    On confirmation, check availability again, create the booking, save it and show the Booking ID.

### 5.3 Confirmation page

 ●    Show the unique Booking ID prominently.
 ●    Show customer name and mobile number.
 ●    Show each session separately with station, game, date, time range and price.
 ●    Show the combined total.
 ●    Show booking status as Confirmed.
 ●    Provide a print receipt action.

### 5.4 Customer validation

 ●    Name is required and must not be blank.
 ●    Mobile number is required and must pass a reasonable phone-number validation for the chosen locale.
 ●    At least one valid session is required.
 ●    Every session must have a valid station, enabled game, valid start/end time and 30-minute-aligned duration.
 ●    Disclaimer acknowledgement is required.
 ●    If any session becomes unavailable before confirmation, do not save the booking. Explain which session conflicts and
         allow the customer to change it.

---

## 6. Single-session booking example

 Example A: A customer wants to play GTA 6 on PS5 from 6:00 PM to 7:00 PM. The minimum booking unit is 30 minutes,
 so this session contains two blocks.

     Item                                        Value

     Station                                     PS5

     Game                                        GTA 6

     Start                                       6:00 PM

     End                                         7:00 PM

     Duration                                    60 minutes

     Number of blocks                            2 × 30 minutes

     Price per 30 minutes                        ■150 (illustrative example only)

     Session total                               2 × ■150 = ■300


 What the website should do
 1         Customer selects PS5 and GTA 6.
 2         Customer selects 6:00 PM as the start and 7:00 PM as the end.
 3         The app identifies two 30-minute blocks: 6:00–6:30 and 6:30–7:00.
 4         The app checks whether PS5 is free for both blocks.
 5         If both are free, the booking summary shows 60 minutes and ■300.
 6         Customer enters their details, accepts the disclaimer and confirms.
 7         The app creates one Booking ID and one session under that booking.

 Illustrative price note: ■150 is used only to demonstrate the calculation. The actual price must come from the
 Admin-managed game/station price settings. Do not hard-code this example price as the real business price.

## 7. Multiple-session booking example

 Example B: The same customer wants two sessions in one checkout: PS5 GTA 6 from 6:00 PM to 7:00 PM, then JCB
 Sand from 7:00 PM to 8:00 PM.

     Session         Station / Game                      Time                       Duration      Example rate     Total

     1               PS5 / GTA 6                         6:00–7:00 PM               60 min        ■150 / 30 min    ■300

     2               JCB Sand / JCB Sand Game            7:00–8:00 PM               60 min        ■100 / 30 min    ■200

                                                                                                  Combined total   ■500


 Expected result
 ●       There is one overall Booking ID for the checkout.
 ●       The booking contains two separate session records.
 ●       Each session stores its own station, game, time range, block count and captured price.
 ●       The combined total is ■500 in this illustrative example.
 ●       PS5 and JCB Sand are different physical stations, so they can operate simultaneously. In this example they are
          sequential, but they could also overlap if both stations are available.

---

●   The customer confirmation page and admin booking detail must show both sessions.

 Do not treat a multi-session booking as one long session on one station. Each session must be checked against
 its own station.

---

## 8. Booking logic and conflict prevention

 The most important rule is that a physical station cannot be booked by two customers at overlapping times. The game
 title is not enough to identify the conflict; the station is the shared resource.

### 8.1 Conflict examples

     Existing booking                New request                         Result          Reason

     PS4 GTA 5, 6:00–7:00 PM         PS4 God of War 3, 6:30–7:00 PM      Reject          Both use the same PS4 station and overlap.

     System Forza, 6:00–7:00 PM      System Assetto Corsa, 6:30–7:30     Reject          Both use the same System station and
                                     PM                                                  overlap.

     PS5 GTA 6, 6:00–7:00 PM         JCB Sand, 6:00–7:00 PM              Allow           Different physical stations.

     PS5 GTA 6, 6:00–7:00 PM         PS5 GTA 6, 7:00–8:00 PM             Allow           Same station but no time overlap.

### 8.2 Overlap rule

 Two sessions on the same station conflict when the new session starts before the existing session ends AND the new
 session ends after the existing session starts. In simple words, if any part of the time ranges overlaps, reject the new
 booking.

 JavaScript example
            function sessionsOverlap(startA, endA, startB, endB) { return startA < endB && endA > startB; } //
            A station conflict exists when: // same station ID AND sessionsOverlap(...) is true.

### 8.3 30-minute block rules

 ●     All start and end times must align to 30-minute boundaries.
 ●     Duration must be at least 30 minutes.
 ●     A 60-minute booking uses two blocks; a 90-minute booking uses three blocks.
 ●     The end time is exclusive. A 6:00–7:00 booking does not conflict with a 7:00–8:00 booking.
 ●     A station's slot must be available for every block in the requested session.

### 8.4 Booking status and slot state

     Booking status               Meaning                                             Effect on availability

     Confirmed                    Customer booking has been successfully saved.       Blocks are unavailable to other customers.

     Completed                    Admin marks the session/booking finished.           Past blocks remain in history; they are not
                                                                                      deleted.

     Cancelled                    Admin cancels the booking.                          Release future blocks according to the app's
                                                                                      cancellation action.

     Released / No-show           Admin manually releases a booking when the          Require confirmation; record the action in demo
     handling                     customer does not arrive.                           history if possible.

 Do not use Pending as the normal successful booking status. A successful customer booking becomes
 Confirmed immediately.

---

## 9. Pricing calculation

 The Admin can set the price for each game or the relevant station/game configuration per 30-minute block. The customer
 sees the price before confirming. A booking must save the price that was active at the time it was created.

 Formula
 Number of blocks = session duration in minutes ÷ 30
 Session price = number of blocks × price per 30 minutes
 Booking total = sum of all session prices

 Example: 90 minutes at ■120 per 30 minutes = 3 × ■120 = ■360.

 Price snapshot rule
 ●   When the booking is created, copy the current rate into that session's saved price fields.
 ●   If Admin changes the game's price later, new bookings use the new price.
 ●   Existing bookings continue to show the original captured price.
 ●   Do not recalculate old bookings using the latest game price.

 Do not add taxes, deposits, discounts or online payment unless the project owner supplies those rules. No
 payment gateway is included in this frontend phase.

---

## 10. Admin Dashboard: complete workflow

 The Admin Dashboard is a separate area for staff. It should read and update the same demo data used by the customer
 site.

### 10.1 Admin login

 ●   Provide a separate login page.
 ●   For a frontend-only prototype, use a clearly labelled demo login or simple local demo authentication.
 ●   Do not claim that frontend-only authentication is secure. Real authentication must be implemented by a backend later.
 ●   Do not place admin management controls inside the customer navigation.

### 10.2 Dashboard overview

 ●   Show total bookings, total revenue, active/available slots and today's players when these values can be calculated from
      saved demo data.
 ●   Show recent bookings with Booking ID, game/session, time, status and amount.
 ●   Show a slot summary and quick settings if included in the reference layout.
 ●   Do not hard-code dashboard metrics; derive them from the booking data.

### 10.3 Game management

 ●   List all stations and their games.
 ●   Add, edit, enable and disable games.
 ●   Edit the price per 30 minutes.
 ●   Add, replace, remove and reorder posters.
 ●   Validate required fields before saving.
 ●   Disabling a game prevents new bookings but does not erase existing bookings.

### 10.4 Slot management

 ●   Create slots for a station and date/time schedule.
 ●   Remove or disable future slots that are not already booked.
 ●   Extend the available schedule.
 ●   Mark a slot unavailable for maintenance or other reasons.
 ●   View available, booked and disabled states.
 ●   If releasing a booked slot, show a confirmation step and explain which booking will be affected.

### 10.5 Booking management

 ●   Show customer name, mobile number, Booking ID and all sessions.
 ●   Search by Booking ID, customer name or mobile number.
 ●   Filter by date, station and status.
 ●   Mark a booking Completed or Cancelled.
 ●   Release a booked slot manually for a no-show only after confirmation.
 ●   Do not silently overwrite, delete or alter booking data.

### 10.6 Reports

 ●   Show daily booking count.
 ●   Show daily revenue based on confirmed/completed booking rules defined by the implementation; make the rule visible.

---

●   Show station/game breakdown if useful.
 ●   Use the saved booking price snapshots, not current catalogue prices.

### 10.7 Settings and printing

 ●   Provide settings for default price where applicable, minimum booking duration (30 minutes), business display details and
      printer preferences.
 ●   Do not invent a phone number, shop address or business name. Use editable placeholders until supplied.
 ●   Provide a print-ready booking receipt and manual browser print fallback.
 ●   Show printer connection/preferences UI if needed, but do not claim actual Bluetooth auto-print works without real device
      integration and testing.

---

## 11. Data structure

 A data structure is simply the shape in which the app stores information. Use unique IDs to connect records. Avoid
 storing the same important fact in many unrelated places.

     Record                Important fields                                                          Purpose

     Station               id, name, type, enabled                                                   Represents one physical
                                                                                                     screen/resource.

     Game                  id, stationId, name, enabled, pricePer30Min, posterIds                    A game that belongs to one station.

     Poster                id, gameId or stationId, imagePath, order, enabled                        Image shown for a game/station.

     Slot / schedule       id, stationId, date, startTime, endTime, state                            Defines when a station can be
                                                                                                     booked.

     Customer              id, name, mobile                                                          Customer contact details.

     Booking               id, customerId, createdAt, status, total, disclaimerAccepted              One complete checkout.

     Booking session       id, bookingId, stationId, gameId, date, startTime, endTime, blockCount,   One individual session within a
                           capturedRate, total                                                       booking.


 Important relationships
 ●      One station can have multiple games.
 ●      Each game belongs to one station.
 ●      One booking belongs to one customer.
 ●      One booking contains one or more sessions.
 ●      Each session belongs to one station and one game.
 ●      A session must use a game that belongs to the selected station.

 Sample booking object (simplified)
               { "id": "GC-20261205-AB12", "customer": { "name": "Example Customer", "mobile": "9876543210" },
               "status": "Confirmed", "disclaimerAccepted": true, "sessions": [ { "stationId": "ps5", "gameId":
               "gta-6", "startTime": "18:00", "endTime": "19:00", "blockCount": 2, "capturedRate": 150, "total":
               300 } ], "total": 300 }

 The example Booking ID and customer details are demonstration values only. The app must generate unique IDs at runtime.

---

12. localStorage and demo persistence
 localStorage is browser storage. It lets the demo save data on the same browser so that refreshing the page does not
 immediately erase the stations, games and bookings.

 What should be saved
 ●   Stations and game catalogue.
 ●   Poster paths/references and poster ordering.
 ●   Price and enabled/disabled settings.
 ●   Slot schedules and manual availability changes.
 ●   Bookings, sessions, customer details and captured prices.
 ●   Relevant admin demo settings.

 Storage rules
 ●   Create a storage service with functions such as loadData(), saveData(), addBooking(), updateGame() and updateSlot().
 ●   Validate loaded data and provide safe initial demo data if storage is empty or invalid.
 ●   Do not overwrite existing saved data every time the app starts.
 ●   Provide a deliberate Reset Demo Data action only if included; require confirmation and clearly explain what will be reset.
 ●   Do not allow demo reset to happen accidentally.

 Important limitation

 localStorage belongs to one browser profile on one device. Two different customers on different phones do not share the
 same localStorage. Therefore this prototype cannot guarantee that two devices will never book the same slot. Production
 booking must use a backend that checks and reserves the station/time atomically.

---

## 13. Visual design and theme requirements

 The website must use a GTA 6 / Vice City-inspired cinematic 2D design. The two supplied reference images are the
 visual source of truth: one image shows the Customer Website and the other shows the Admin Dashboard.

### 13.1 Visual direction

 ●   Use a dark cinematic base with sunset-inspired pink, purple and orange colours.
 ●   Use city skyline, palm-tree and gaming-themed background artwork where supplied or legally usable.
 ●   Use clear game posters and station icons.
 ●   Use high-contrast text so controls remain readable.
 ●   Use clean 2D cards, buttons, borders, gradients and restrained shadows.
 ●   Use simple hover states and subtle transitions only where they support usability.

### 13.2 Explicitly avoid

 ●   No 3D buttons or 3D cards.
 ●   No 3D transformations or 3D interface effects.
 ●   No excessive glassmorphism.
 ●   No heavy neon glow or decorative effects that make text difficult to read.
 ●   No excessive parallax or distracting animations.
 ●   Do not invent a different visual layout. Match the supplied reference images as closely as practical.

### 13.3 Customer reference layout

 ●   Top navigation with brand, Home, PS5, PS4, System, JCB Sand and Admin Login.
 ●   Large cinematic hero area with a booking call-to-action.
 ●   Four station/game panels with poster imagery and the correct carousel rules.
 ●   A booking area with station selection, time slots, price and confirmation action.
 ●   Footer area with concise service information.

### 13.4 Admin reference layout

 ●   Separate left sidebar with dashboard and management navigation.
 ●   Dashboard header with admin greeting and basic status information.
 ●   Summary cards for bookings, revenue, active slots and players where data exists.
 ●   Game management area, recent bookings, slot management and quick settings.
 ●   Keep the interface readable and usable at smaller screen widths.

### 13.5 Responsive behaviour

 ●   Desktop: use the reference's multi-column layout where space allows.
 ●   Tablet: reduce columns and allow panels to stack without clipping.
 ●   Mobile: use a compact navigation pattern, stack cards and make slot controls easy to tap.
 ●   Posters must preserve their aspect ratio and must not stretch.
 ●   Tables should become scrollable or transform into readable stacked rows on small screens.
 ●   Do not hide essential booking or admin actions on mobile.

 Image and asset handling

---

Use supplied reference images as visual guidance, not as a single flattened screenshot background. Build real
 HTML/React components for navigation, cards, posters, slots, forms and tables. Use individual assets for logos,
 backgrounds and game posters. Do not use copyrighted game artwork unless the project owner has permission or
 supplies approved assets. If an asset is missing, use a clearly replaceable placeholder rather than a broken image.

---

## 14. Validation, errors and accessibility

 A good booking website explains what happened and what the customer can do next. Do not silently ignore an invalid
 action.

     Situation                                   Expected behaviour

     Customer has not selected a game            Show a clear message and prevent confirmation.

     Start/end time is invalid                   Explain that the duration must be at least 30 minutes and align to 30-minute blocks.

     A slot is already booked                    Show it as unavailable and prevent selection.

     A conflict is found at final confirmation   Do not save. Identify the conflicting session and let the customer edit it.

     Name or mobile is missing                   Show field-level validation.

     Disclaimer not accepted                     Keep confirmation disabled or explain that acknowledgement is required.

     Poster image is missing                     Show a designed placeholder, not a broken image icon.

     localStorage data is invalid                Recover safely using valid demo data and avoid crashing the app.


 Accessibility basics
 ●      Use readable text contrast on dark backgrounds.
 ●      Buttons and inputs must have clear labels.
 ●      Do not rely only on colour to show available/booked/disabled; include text or icons too.
 ●      All important actions should work with a keyboard.
 ●      Provide visible focus styles.
 ●      Use meaningful alt text for game posters and informative images.
 ●      Respect reduced-motion preferences.

---

## 15. End-to-end development workflow

 Build the project in phases. Finish and test each phase before moving on. This reduces the chance of having a beautiful
 screen with broken booking logic.

  Phase                Work to complete                                                           Done when

## 1. Project setup     Create Vite React JavaScript project, install dependencies, set up         Project runs locally without errors.

                       routes and global CSS.

## 2. Data              Create station, game, poster and settings demo data; define IDs and        All four stations and their games load

  foundation           relationships.                                                             correctly.

## 3. Storage           Create localStorage read/write helpers and safe initialization.            Refresh keeps demo data and does not

  services                                                                                        overwrite it.

## 4. Shared            Build header, buttons, cards, poster display, status labels, form fields   Components can be reused across pages.

  components           and modal.

## 5. Customer          Build home, station/game browsing, booking and confirmation pages.         Customer can navigate the complete

  pages                                                                                           journey.

## 6. Booking           Implement 30-minute blocks, availability, conflict checking, price         Single and multiple bookings pass test

  engine               calculation and Booking ID generation.                                     cases.

## 7. Admin pages       Build login demo, dashboard, game, poster, slot, booking, report and       Admin changes update shared demo data.

                       settings pages.

## 8. Receipt           Build print-ready receipt and browser print fallback.                      Receipt preview contains all booking

                                                                                                  sessions and totals.

## 9. Responsive        Check desktop, tablet and mobile layouts.                                  No clipped or unusable essential controls.

  pass

## 10. Final QA         Run acceptance checklist and fix errors.                                   All frontend tests pass or remaining issues

                                                                                                  are documented.


 Suggested project commands
           npm create vite@latest game-centre -- --template react cd game-centre npm install npm run dev

 When the work is ready for a production build, run:
           npm run build

 The exact commands may vary slightly with the installed Node.js/npm version. Document the versions used in the final report.

---

## 16. Testing plan and acceptance checklist

 The developer must test real interactions, not only check that pages look correct. Use the following checklist before
 declaring the frontend complete.

 Customer tests
 ●   Home page loads and all station sections are visible.
 ●   PS5 shows GTA 6 with three carousel posters.
 ●   PS4 shows the four specified games, each with one poster.
 ●   System shows the three specified games, each with one poster.
 ●   JCB Sand shows three carousel posters.
 ●   Disabled games cannot be booked.
 ●   Customer can select a 30-minute session.
 ●   Customer can select a 60-minute and 90-minute session.
 ●   Customer can add more than one session to one checkout.
 ●   Customer name, mobile and disclaimer are validated.
 ●   Successful booking creates a unique Booking ID.
 ●   Confirmation shows every session and the correct total.
 ●   Print receipt opens the browser print dialog.

 Booking logic tests
 ●   PS4 GTA 5 6:00–7:00 blocks PS4 God of War 3 6:30–7:00.
 ●   System Forza 6:00–7:00 blocks System Assetto Corsa 6:30–7:30.
 ●   PS5 and JCB Sand can be booked for the same overlapping time.
 ●   Same station can be booked again immediately after the previous session ends.
 ●   A multi-session checkout validates every session before saving any of them.
 ●   Changing a game price does not alter an existing booking's captured price.

 Admin tests
 ●   Admin login route opens separately from customer pages.
 ●   Admin can add, edit, enable and disable games.
 ●   Admin can add, replace, remove and reorder posters.
 ●   Admin can create, disable and extend slots.
 ●   Admin can view customer bookings and search/filter them.
 ●   Admin can mark bookings Completed or Cancelled.
 ●   Releasing a booked slot requires confirmation.
 ●   Dashboard figures are derived from saved bookings.
 ●   Daily report uses captured booking prices.
 ●   Admin changes appear on the customer site after the data updates.

 Persistence and responsive tests
 ●   Refresh the browser and confirm saved demo data remains.
 ●   Close and reopen the same browser profile and confirm localStorage data remains.

---

●   Test desktop, tablet and mobile widths.
 ●   Check that there are no console errors, broken images or dead buttons.
 ●   Check keyboard focus and reduced-motion behaviour.

---

## 17. What this frontend can and cannot do

     Capability                          Frontend demo can do?             Production requirement

     Browse games and posters            Yes                               Backend catalogue optional but recommended.

     Admin edits saved in same browser   Yes, with localStorage            Backend API and database for shared admin data.

     Booking persistence on same         Yes                               Backend database for central records.
     device

     Prevent conflicts in one browser    Yes, with local checks            Server-side atomic reservation/locking.

     Prevent two devices booking same    No guarantee                      Backend must validate and reserve atomically.
     slot

     Secure admin authentication         No, not with frontend-only code   Backend authentication and authorization.

     Daily reports across devices        Only local demo data              Central database and reporting logic.

     Print receipt manually              Yes, browser print                No special backend required for basic printing.

     Bluetooth auto-print                Not guaranteed                    Compatible printer integration, browser/device support and
                                                                           real testing.


 Future backend integration design
 Keep all storage access inside service functions. The React pages should call functions such as getGames(),
 getAvailableSlots(), createBooking() and updateBookingStatus(). In this phase these functions use localStorage. Later
 the inside of those functions can call backend APIs, while most page components remain unchanged.

 Production booking must work like this
 1       Customer selects sessions and submits the booking request.
 2       Frontend sends all requested sessions to the backend.
 3       Backend checks every station/time range against central bookings.
 4       Backend reserves all requested sessions as one transaction or rejects the whole request.
 5       Backend creates the Booking ID and saves captured prices.
 6       Frontend displays the backend-confirmed result.

 This is essential because checking availability only in the browser is not enough when multiple customers use
 different devices.

---

## 18. Instructions for the AI coding agent

 Give this PDF to an AI coding agent together with the two approved reference images. The agent must use this
 document as the complete functional specification.

 Required working method
 1     Read this entire PDF before writing code.
 2     Inspect the supplied reference images. Identify which is the Customer Website and which is the Admin Dashboard.
 3     Start from an empty project folder unless an existing folder is explicitly supplied and approved for reuse.
 4     Use only React, JavaScript, CSS and Vite as the core stack. Do not add unnecessary frameworks or dependencies.
 5     Create a short implementation plan and then build the actual working frontend.
 6     Implement all requirements in this PDF. Do not stop after creating static mockup pages.
 7     Keep booking rules in reusable JavaScript service/utility functions rather than duplicating them inside page components.
 8     Keep localStorage access in service functions so backend integration can be added later.
 9     Use the reference images as the source of truth for visual appearance. The PDF is the source of truth for functionality.
 10    Do not add 3D UI effects. Use the specified cinematic 2D GTA-inspired design.
 11    Test single bookings, multiple bookings, station conflicts, price snapshots, admin updates and refresh persistence.
 12    Fix discovered issues before reporting completion.

 Final report required from the agent
 ●    Project architecture and folder structure created.
 ●    Pages and features implemented.
 ●    Files created and modified.
 ●    Booking rules and examples tested.
 ●    Test results: passed, failed and not tested.
 ●    Known limitations and backend integration requirements.
 ●    How to install and run the project.
 ●    Any requirement that remains incomplete, with a clear reason.

 Do not claim that a feature is complete just because a button or screen exists. It is complete only when its
 interaction has been implemented and tested.

## 19. Final definition of done

 The frontend is ready for review when all of the following are true:
 ●    All customer and admin pages exist and navigation works.
 ●    The four physical stations and all specified games are represented correctly.
 ●    Poster behaviour follows the station-specific rules.
 ●    Single and multiple-session bookings work.
 ●    30-minute blocks and station-level conflict checks work.
 ●    Booking IDs are unique and confirmation details are correct.
 ●    Customer details and disclaimer are validated.
 ●    Admin can manage games, posters, slots and bookings.
 ●    Price snapshots remain unchanged for existing bookings.

---

●   Dashboard and daily reports calculate from saved demo data.
 ●   Receipt is print-ready with manual browser print fallback.
 ●   localStorage persistence works in the same browser.
 ●   The GTA-inspired 2D design follows the supplied reference images.
 ●   Responsive layouts and basic accessibility are checked.
 ●   All limitations are clearly documented and no unsupported production claims are made.


 End of specification
 Build the complete frontend from the beginning using this guide. Prioritise correct booking behaviour, clear user
 journeys, maintainable code and faithful reproduction of the supplied visual references. Keep the technology
 stack small and leave backend integration for a later phase.
