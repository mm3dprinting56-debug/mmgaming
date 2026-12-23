import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import { useAppContext } from '../../context/StoreContext';
import { DraftSessionInput, StationId } from '../../types/models';
import { getComputedSlotsForStation, validateSessionRequest } from '../../services/bookingEngine';
import { createBooking } from '../../services/catalogService';
import {
  formatReadableDate,
  formatTime12Hour,
  formatTimeRange12Hour,
  getTodayDateString,
  isValidDateString,
  minutesToTime,
  sessionsOverlap,
  splitIntoHourlyBlocks,
  timeToMinutes,
} from '../../utils/dateTime';
import {
  calculateBookingTotal,
  calculateSessionQuote,
  formatCurrency,
  getGamePricePerHour,
} from '../../utils/priceCalculator';
import { generateRecordId } from '../../utils/bookingId';
import { CustomerValidationErrors, validateCheckoutForm } from '../../utils/validators';
import { getPosterUrl, STATION_THEME } from '../../data/gameMedia';
import { SessionCountdown } from '../../components/arena/SessionCountdown';
import { SuccessPulse } from '../../components/arena/SuccessPulse';
import { ClockTimePicker } from '../../components/booking/ClockTimePicker';
import { isGameBookable, isGameComingSoon } from '../../utils/gameStatus';

const STEPS = [
  { id: 1, label: 'Station' },
  { id: 2, label: 'Game' },
  { id: 3, label: 'Date & time' },
  { id: 4, label: 'Your details' },
  { id: 5, label: 'Review' },
];

const SUCCESS_MS = 950;

export const BookingPage: React.FC = () => {
  const { store, search, navigate } = useAppContext();
  const reduced = useReducedMotion();
  const [now, setNow] = useState(() => new Date());
  const today = useMemo(() => getTodayDateString(now), [now]);
  const topRef = useRef<HTMLDivElement>(null);
  const detailsFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const params = useMemo(() => new URLSearchParams(search), [search]);
  const stationParam = params.get('station') as StationId | null;
  const gameParam = params.get('game');
  const dateParam = params.get('date');
  const startParam = params.get('start');

  const stationProvided = !!stationParam && store.stations.some((s) => s.id === stationParam);
  const initialStation: StationId = stationProvided ? (stationParam as StationId) : 'ps5';
  const gameProvided =
    !!gameParam &&
    store.games.some(
      (g) =>
        g.id === gameParam &&
        g.stationId === initialStation &&
        isGameBookable(g)
    );

  const [step, setStep] = useState<number>(gameProvided ? 3 : stationProvided ? 2 : 1);
  const [maxStep, setMaxStep] = useState<number>(step);

  const [stationId, setStationId] = useState<StationId>(initialStation);
  const [date, setDate] = useState<string>(
    dateParam && isValidDateString(dateParam) ? dateParam : today
  );
  const [selectedStartTime, setSelectedStartTime] = useState<string>(startParam || '');
  const [selectedEndTime, setSelectedEndTime] = useState<string>('');
  const [clockPicker, setClockPicker] = useState<'start' | 'end' | null>(null);

  const enabledGamesForStation = useMemo(
    () =>
      store.games.filter(
        (g) =>
          g.stationId === stationId &&
          !g.archived &&
          g.status !== 'Hidden' &&
          (g.enabled || isGameComingSoon(g))
      ),
    [store.games, stationId]
  );

  const [gameId, setGameId] = useState<string>(() => {
    if (gameProvided && gameParam) return gameParam;
    return     store.games.find((g) => g.stationId === initialStation && isGameBookable(g))?.id || '';
  });

  useEffect(() => {
    if (!enabledGamesForStation.some((g) => g.id === gameId && isGameBookable(g))) {
      setGameId(enabledGamesForStation.find(isGameBookable)?.id || '');
    }
  }, [enabledGamesForStation, gameId]);

  const [cartSessions, setCartSessions] = useState<DraftSessionInput[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<CustomerValidationErrors>({});
  const [checkoutErrors, setCheckoutErrors] = useState<string[]>([]);
  const [conflictingIds, setConflictingIds] = useState<string[]>([]);
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    setDate((current) => (current < today ? today : current));
  }, [today]);

  const computedSlots = useMemo(
    () => getComputedSlotsForStation(store, stationId, date, now),
    [store, stationId, date, now]
  );


  const selectedRangeStarts = useMemo(() => {
    if (!selectedStartTime || !selectedEndTime) return new Set<string>();
    return new Set(splitIntoHourlyBlocks(selectedStartTime, selectedEndTime).map((b) => b.startTime));
  }, [selectedStartTime, selectedEndTime]);

  const inCartStarts = useMemo(() => {
    const set = new Set<string>();
    for (const s of cartSessions) {
      if (s.stationId === stationId && s.date === date) {
        for (const b of splitIntoHourlyBlocks(s.startTime, s.endTime)) set.add(b.startTime);
      }
    }
    return set;
  }, [cartSessions, stationId, date]);

  const currentGame = store.games.find((g) => g.id === gameId) || null;
  const currentStation = store.stations.find((s) => s.id === stationId)!;
  const theme = STATION_THEME[stationId];
  const symbol = store.settings.currencySymbol;

  const currentQuote = useMemo(() => {
    if (!currentGame || !selectedStartTime || !selectedEndTime) return null;
    return calculateSessionQuote(
      selectedStartTime,
      selectedEndTime,
      getGamePricePerHour(currentGame)
    );
  }, [currentGame, selectedStartTime, selectedEndTime]);

  const dayChips = useMemo(() => {
    const [y, m, d] = today.split('-').map(Number);
    return Array.from({ length: 14 }, (_, i) => {
      const dt = new Date(y, m - 1, d + i);
      return {
        value: getTodayDateString(dt),
        weekday: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
        day: dt.getDate(),
        month: dt.toLocaleDateString('en-IN', { month: 'short' }),
      };
    });
  }, [today]);

  const go = useCallback((n: number) => {
    setStep(n);
    setMaxStep((m) => Math.max(m, n));
    window.setTimeout(() => {
      const behavior = window.matchMedia('(max-width: 767px)').matches ? 'auto' : 'smooth';
      topRef.current?.scrollIntoView({ behavior, block: 'start' });
    }, 30);
  }, []);

  const resetTimeSelection = () => {
    setSelectedStartTime('');
    setSelectedEndTime('');
    setClockPicker(null);
    setFeedback(null);
  };

  const handleSlotPick = (start: string) => {
    setFeedback(null);
    if (!selectedStartTime) {
      setSelectedStartTime(start);
      const end = minutesToTime(timeToMinutes(start) + 60);
      setSelectedEndTime(end);
      return;
    }
    const startMins = timeToMinutes(selectedStartTime);
    const clickedMins = timeToMinutes(start);
    if (clickedMins > startMins) {
      const end = minutesToTime(clickedMins + 60);
      if (currentGame) {
        const candidate: DraftSessionInput = { id: 'grid-probe', stationId, gameId: currentGame.id, date, startTime: selectedStartTime, endTime: end };
        const check = validateSessionRequest(store, candidate, now);
        if (!check.valid) { setFeedback({ type: 'error', message: check.error || 'That range is not available.' }); return; }
      }
      setSelectedEndTime(end);
    } else if (clickedMins === startMins) {
      setSelectedEndTime(minutesToTime(startMins + 60));
    } else {
      setSelectedStartTime(start);
      setSelectedEndTime(minutesToTime(clickedMins + 60));
    }
  };

  /** Validates the current selection and adds it to the checkout. Returns true on success. */
  const addCurrentToCart = (): boolean => {
    setFeedback(null);
    setCheckoutErrors([]);
    setConflictingIds([]);

    if (!currentGame) {
      setFeedback({ type: 'error', message: 'Choose a game for this station first.' });
      return false;
    }
    if (!selectedStartTime || !selectedEndTime) {
      setFeedback({ type: 'error', message: 'Pick an available start time.' });
      return false;
    }

    const candidate: DraftSessionInput = {
      id: generateRecordId('draft'),
      stationId,
      gameId: currentGame.id,
      date,
      startTime: selectedStartTime,
      endTime: selectedEndTime,
    };

    const storeCheck = validateSessionRequest(store, candidate, new Date());
    if (!storeCheck.valid) {
      setFeedback({ type: 'error', message: storeCheck.error || 'That time range is not available.' });
      return false;
    }

    const cartOverlap = cartSessions.find(
      (e) =>
        e.stationId === candidate.stationId &&
        e.date === candidate.date &&
        sessionsOverlap(candidate.startTime, candidate.endTime, e.startTime, e.endTime)
    );
    if (cartOverlap) {
      setFeedback({
        type: 'error',
        message: `This overlaps a session already in your booking for ${currentStation.shortName} (${formatTimeRange12Hour(
          cartOverlap.startTime,
          cartOverlap.endTime
        )}). Choose another time or station.`,
      });
      return false;
    }

    setCartSessions((prev) => [...prev, candidate]);
    setSelectedStartTime('');
    setFieldErrors((prev) => ({ ...prev, sessions: undefined }));
    return true;
  };

  const handleContinueFromTime = () => {
    if (selectedStartTime) {
      if (!addCurrentToCart()) return;
    } else if (cartSessions.length === 0) {
      setFeedback({ type: 'error', message: 'Pick an available start time to continue.' });
      return;
    }
    go(4);
  };

  const handleAddAnother = () => {
    if (!addCurrentToCart()) return;
    setFeedback({ type: 'success', message: 'Session added. Choose another station or game, or continue to your details.' });
    go(1);
  };

  const handleRemoveCartSession = (id: string) => {
    setCartSessions((prev) => prev.filter((s) => s.id !== id));
    setConflictingIds((prev) => prev.filter((c) => c !== id));
    setCheckoutErrors([]);
  };

  const enrichedCart = useMemo(
    () =>
      cartSessions.map((draft) => {
        const st = store.stations.find((s) => s.id === draft.stationId);
        const gm = store.games.find((g) => g.id === draft.gameId);
        return {
          draft,
          stationShortName: st?.shortName || draft.stationId,
          stationName: st?.name || draft.stationId,
          gameName: gm?.name || draft.gameId,
          quote: calculateSessionQuote(
            draft.startTime,
            draft.endTime,
            gm ? getGamePricePerHour(gm) : 0
          ),
        };
      }),
    [cartSessions, store.stations, store.games]
  );

  const combinedTotal = useMemo(
    () => calculateBookingTotal(enrichedCart.map((i) => i.quote.sessionTotal)),
    [enrichedCart]
  );

  const handleDetailsNext = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCheckoutForm({
      customer: { name: customerName, mobile: customerMobile },
      disclaimerAccepted,
      sessionCount: cartSessions.length,
    });
    setFieldErrors(check.errors);
    if (!check.valid) return;
    go(5);
  };

  const handleConfirmBooking = () => {
    setCheckoutErrors([]);
    setConflictingIds([]);

    const check = validateCheckoutForm({
      customer: { name: customerName, mobile: customerMobile },
      disclaimerAccepted,
      sessionCount: cartSessions.length,
    });
    setFieldErrors(check.errors);
    if (!check.valid) {
      go(4);
      return;
    }

    const result = createBooking(cartSessions, { name: customerName, mobile: customerMobile }, disclaimerAccepted);
    if (!result.ok) {
      setCheckoutErrors(result.errors);
      setConflictingIds(result.conflictingSessionIds);
      return;
    }

    const target = `/booking/${result.booking.id}`;
    if (reduced) {
      navigate(target);
      return;
    }
    setCelebrating(true);
    window.setTimeout(() => navigate(target), SUCCESS_MS);
  };

  const backdrop = currentGame ? getPosterUrl(store, currentGame.id) : '';
  const stepTitles = ['Choose a station', 'Choose a game', 'Pick a date and time', 'Your details', 'Review and confirm'];
  const canContinueTime = !!selectedStartTime || cartSessions.length > 0;
  const mobileNextLabel =
    step === 1 ? 'Choose station' : step === 2 ? 'Choose game' : step === 3 ? 'Continue' : step === 4 ? 'Review' : 'Confirm';
  const mobileNextDisabled =
    step < 3 || (step === 3 && !canContinueTime) || (step === 5 && (celebrating || cartSessions.length === 0));
  const handleMobileNext = () => {
    if (step === 3) handleContinueFromTime();
    else if (step === 4) detailsFormRef.current?.requestSubmit();
    else if (step === 5) handleConfirmBooking();
  };

  return (
    <>
    {clockPicker && (
      <ClockTimePicker
        label={clockPicker === 'start' ? 'Start time' : 'End time'}
        value={clockPicker === 'start' ? selectedStartTime : selectedEndTime}
        slots={computedSlots}
        startTime={clockPicker === 'end' ? selectedStartTime : undefined}
        cartBlockedStarts={inCartStarts}
        onClose={() => setClockPicker(null)}
        onChange={(time) => {
          if (clockPicker === 'start') {
            setSelectedStartTime(time);
            setSelectedEndTime(minutesToTime(timeToMinutes(time) + 60));
          } else {
            if (!currentGame) return;
            const candidate: DraftSessionInput = {
              id: 'clock-probe',
              stationId,
              gameId: currentGame.id,
              date,
              startTime: selectedStartTime,
              endTime: time,
            };
            const check = validateSessionRequest(store, candidate, new Date());
            const overlap = cartSessions.some((e) =>
              e.stationId === stationId && e.date === date &&
              sessionsOverlap(selectedStartTime, time, e.startTime, e.endTime)
            );
            if (!check.valid || overlap) {
              setFeedback({
                type: 'error',
                message: check.valid
                  ? 'This end time overlaps a session already in your booking.'
                  : (check.error || 'That end time is not available.')
              });
              return;
            }
            setSelectedEndTime(time);
          }
          setFeedback(null);
        }}
      />
    )}
    <CustomerLayout activeStation={stationId}>
      <div className="mm-booking-page relative min-h-[calc(100svh-4rem)] overflow-x-clip" data-station={stationId}>
        {backdrop && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.12] blur-sm transition-opacity duration-700"
            style={{ backgroundImage: `url(${backdrop})` }}
          />
        )}
        <div className="mm-booking-shade pointer-events-none absolute inset-0" />

        <div className="relative mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
          <div ref={topRef} className="scroll-mt-24">
            <h1 className="mm-display text-[clamp(2.25rem,5vw,3.75rem)]">Book your session</h1>
            <p className="mm-muted mt-3 max-w-xl text-base">
              No payment online. You pay at the counter. Sessions run in one-hour
              blocks and you get a Booking ID straight away.
              {' '}<strong>{store.settings.open24Hours ? 'Open 24 hours.' : `Open ${store.settings.operatingOpenTime} – ${store.settings.operatingCloseTime}.`}</strong>
            </p>
          </div>

          {/* Stepper */}
          <ol className="mt-8 flex items-center gap-1 sm:gap-2" aria-label="Booking steps">
            {STEPS.map((s) => {
              const done = s.id < step;
              const current = s.id === step;
              const reachable = s.id <= maxStep && s.id !== step;
              return (
                <li key={s.id} className="flex flex-1 items-center gap-2">
                  <button
                    type="button"
                    disabled={!reachable}
                    onClick={() => go(s.id)}
                    aria-current={current ? 'step' : undefined}
                    className="flex min-h-11 min-w-11 items-center justify-center gap-0 text-left disabled:cursor-default md:min-w-0 md:justify-start md:gap-2"
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                        current
                          ? 'border-[var(--mm-accent)] bg-[var(--mm-accent)] text-white'
                          : done
                          ? 'mm-step-done'
                          : 'border-[var(--mm-line)] text-[var(--mm-text-muted)]'
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : s.id}
                    </span>
                    <span className={`hidden truncate text-sm font-semibold md:block ${current ? 'text-[var(--mm-text)]' : 'text-[var(--mm-text-muted)]'}`}>
                      {s.label}
                    </span>
                  </button>
                  {s.id < STEPS.length && <span data-done={done} className="mm-step-connector h-px flex-1" />}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-base font-semibold text-[var(--mm-text)] md:hidden">
            Step {step} of {STEPS.length}: {stepTitles[step - 1]}
          </p>

          <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <AnimatePresence mode="wait" initial={false}>
                <motion.section
                  key={step}
                  className="mm-card p-4 sm:p-7"
                  initial={reduced ? false : { opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, x: -24 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  <h2 className="mm-display text-3xl">{stepTitles[step - 1]}</h2>

                  {feedback && (
                    <div
                      role="status"
                      className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-sm ${
                        feedback.type === 'error'
                          ? 'border-red-700/35 bg-red-50 text-red-800'
                          : 'border-emerald-700/35 bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {feedback.type === 'error' ? (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      ) : (
                        <Check className="mt-0.5 h-4 w-4 shrink-0" />
                      )}
                      <span>{feedback.message}</span>
                    </div>
                  )}

                  {/* STEP 1 — station */}
                  {step === 1 && (
                    <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {store.stations.map((station) => {
                        const t = STATION_THEME[station.id];
                        const stationGames = store.games.filter((g) => g.stationId === station.id && !g.archived && g.status !== 'Hidden');
                        const games = stationGames.filter(isGameBookable);
                        const comingSoonCount = stationGames.filter(isGameComingSoon).length;
                        const from = games.length ? Math.min(...games.map(getGamePricePerHour)) : null;
                        const imgGame = games[0] || stationGames[0];
                        const img = imgGame ? getPosterUrl(store, imgGame.id) : '';
                        const active = station.id === stationId;
                        return (
                          <button
                            key={station.id}
                            type="button"
                            onClick={() => {
                              setStationId(station.id);
                              resetTimeSelection();
                              go(2);
                            }}
                            aria-pressed={active}
                            className="mm-chip mm-image-card group relative flex min-h-[230px] flex-col justify-end overflow-hidden p-4 text-left sm:min-h-[250px]"
                          >
                            {img && (
                              <img
                                aria-hidden="true"
                                src={img}
                                alt=""
                                loading="lazy"
                                className="mm-image-card__media absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            )}
                            <span aria-hidden="true" className="mm-image-card__scrim absolute inset-0" />
                            <span className="mm-image-card__content relative">
                              <span className="block text-sm font-semibold text-white/95">
                                {station.name}
                              </span>
                              <span className="mm-display mt-1 block text-2xl">{t.title}</span>
                              <span className="mt-1 block text-sm text-white/85">
                                {games.length} {games.length === 1 ? 'game' : 'games'}
                                {comingSoonCount > 0 && ` · +${comingSoonCount} coming soon`}
                                {from !== null && ` · from ${formatCurrency(from, symbol)} / 1 hr`}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* STEP 2 — game */}
                  {step === 2 && (
                    <>
                      <p className="mm-muted mt-2 text-base">
                        {currentStation.description}
                        {currentStation.posterRule !== 'carousel-3' &&
                          ' Games on this station share one screen, so sessions cannot overlap.'}
                      </p>
                      {enabledGamesForStation.length === 0 ? (
                        <div className="mt-5 rounded-lg border border-amber-700/35 bg-amber-50 p-3 text-base text-amber-900">
                          All games on {currentStation.name} are switched off right now. Choose another station.
                        </div>
                      ) : (
                        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {store.games
                            .filter((g) => g.stationId === stationId && !g.archived && g.status !== 'Hidden' && (g.enabled || isGameComingSoon(g)))
                            .map((game) => {
                            const img = getPosterUrl(store, game.id);
                            const selected = game.id === gameId;
                            const comingSoon = isGameComingSoon(game);
                            return (
                              <button
                                key={game.id}
                                type="button"
                                onClick={() => {
                                  if (comingSoon) return;
                                  setGameId(game.id);
                                  resetTimeSelection();
                                  go(3);
                                }}
                                aria-pressed={selected}
                                disabled={comingSoon}
                                className="mm-chip mm-image-card group relative flex min-h-[210px] flex-col justify-end overflow-hidden p-4 text-left disabled:opacity-60 sm:min-h-[230px]"
                              >
                                {img && (
                                  <img
                                    aria-hidden="true"
                                    src={img}
                                    alt=""
                                    loading="lazy"
                                    className="mm-image-card__media absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                  />
                                )}
                                <span aria-hidden="true" className="mm-image-card__scrim absolute inset-0" />
                                <span className="mm-image-card__content relative flex items-end justify-between gap-3">
                                  <span className="min-w-0">
                                    {comingSoon && <span className="mb-2 inline-flex rounded-full bg-white px-3 py-1 text-xs font-bold text-black">COMING SOON</span>}
                                    <span className="mm-display block text-2xl">{game.name}</span>
                                    <span className="mt-0.5 line-clamp-2 block text-sm text-white/85">{game.description}</span>
                                  </span>
                                  <span className="shrink-0 text-sm font-semibold">
                                    {comingSoon ? 'Coming soon' : <>{formatCurrency(getGamePricePerHour(game), symbol)}<span className="block text-xs font-normal text-white/85">per 1 hr</span></>}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}

                  {/* STEP 3 — date, duration, time */}
                  {step === 3 && (
                    <div className="mt-5 space-y-7">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--mm-text)]">Date</h3>
                        <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-2">
                          {dayChips.map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              aria-pressed={date === c.value}
                              onClick={() => {
                                setDate(c.value);
                                resetTimeSelection();
                              }}
                              className="mm-chip flex w-[64px] shrink-0 flex-col items-center py-2"
                            >
                              <span className="mm-subtle text-xs">{c.weekday}</span>
                              <span className="mm-display text-2xl">{c.day}</span>
                              <span className="mm-subtle text-xs">{c.month}</span>
                            </button>
                          ))}
                        </div>
                        <div className="mt-2 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
                          <label htmlFor="booking-date" className="mm-muted text-sm">
                            Another date
                          </label>
                          <input
                            id="booking-date"
                            type="date"
                            value={date}
                            min={today}
                            onChange={(e) => {
                              setDate(e.target.value || today);
                              resetTimeSelection();
                            }}
                            className="mm-input max-w-[200px]"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="grid grid-cols-2 gap-3">
                          <button type="button" onClick={() => setClockPicker('start')} className="mm-chip min-h-16 p-3 text-left">
                            <span className="block text-xs font-semibold text-[var(--mm-text-muted)]">Start time</span>
                            <span className="mm-display mt-1 block text-2xl">{selectedStartTime ? formatTime12Hour(selectedStartTime) : 'Choose'}</span>
                          </button>
                          <button type="button" onClick={() => selectedStartTime && setClockPicker('end')} disabled={!selectedStartTime} className="mm-chip min-h-16 p-3 text-left disabled:opacity-50">
                            <span className="block text-xs font-semibold text-[var(--mm-text-muted)]">End time</span>
                            <span className="mm-display mt-1 block text-2xl">{selectedEndTime ? formatTime12Hour(selectedEndTime) : 'Choose'}</span>
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-base font-semibold text-[var(--mm-text)]">
                            Start time · {currentStation.shortName} · {formatReadableDate(date)}
                          </h3>
                          <div className="mm-muted flex flex-wrap items-center gap-3 text-sm">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="mm-slot-legend-available h-2.5 w-2.5 rounded-sm border" />
                              Available
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--mm-accent)]" />
                              Selected
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="mm-slot-legend-booked h-2.5 w-2.5 rounded-sm border" />
                              Booked
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="mm-slot-legend-disabled h-2.5 w-2.5 rounded-sm border border-dashed" />
                              Disabled
                            </span>
                          </div>
                        </div>

                        {computedSlots.length === 0 ? (
                          <p className="mm-muted mt-3 rounded-lg border border-[var(--mm-line)] p-4 text-base">
                            No slots are scheduled for {currentStation.shortName} on {formatReadableDate(date)}. Try another date.
                          </p>
                        ) : (
                          <div className="mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                            {computedSlots.map((slot) => {
                              const isBooked = slot.status === 'booked';
                              const isDisabled = slot.status === 'disabled';
                              const isInCart = inCartStarts.has(slot.startTime);
                              const isSelected = selectedRangeStarts.has(slot.startTime);
                              const state = isSelected
                                ? 'selected'
                                : isBooked
                                ? 'booked'
                                : isDisabled
                                ? 'disabled'
                                : isInCart
                                ? 'incart'
                                : 'available';
                              const label = state === 'disabled'
                                ? slot.reason || 'Disabled'
                                : { selected: 'Selected', booked: 'Booked', incart: 'In your booking', available: 'Available' }[state];
                              return (
                                <button
                                  key={slot.startTime}
                                  type="button"
                                  data-state={state}
                                  disabled={isBooked || isDisabled || isInCart}
                                  onClick={() => handleSlotPick(slot.startTime)}
                                  aria-pressed={isSelected}
                                  aria-label={`${formatTimeRange12Hour(slot.startTime, slot.endTime)}, ${label}`}
                                  className="mm-slot"
                                >
                                  <span className="block whitespace-nowrap font-mono text-xs font-bold tabular-nums">
                                    {formatTimeRange12Hour(slot.startTime, slot.endTime)}
                                  </span>
                                  <span className="mt-0.5 block text-xs opacity-90">{label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="rounded-lg border border-[var(--mm-line)] bg-[var(--mm-surface-2)] p-4 text-base">
                        {selectedStartTime && selectedEndTime && currentGame && currentQuote ? (
                          <p>
                            <strong>{currentGame.name}</strong> ·{' '}
                            <span className="whitespace-nowrap font-mono tabular-nums text-[var(--mm-accent)]">
                              {formatTimeRange12Hour(selectedStartTime, selectedEndTime)}
                            </span>{' '}
                            · {currentQuote.blockCount} ×{' '}
                            {formatCurrency(currentQuote.ratePerSlot, symbol)} / 1 hr ={' '}
                            <strong>{formatCurrency(currentQuote.sessionTotal, symbol)}</strong>
                          </p>
                        ) : (
                          <p className="mm-subtle">Pick a start time to see your session and price.</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button type="button" onClick={() => go(2)} className="mm-btn mm-btn-ghost mm-btn-sm">
                          <ArrowLeft className="h-4 w-4" /> Back
                        </button>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={handleAddAnother}
                            disabled={!selectedStartTime}
                            className="mm-btn mm-btn-ghost mm-btn-sm disabled:opacity-40"
                          >
                            <Plus className="h-4 w-4" /> Add another session
                          </button>
                          <button
                            type="button"
                            onClick={handleContinueFromTime}
                            disabled={!canContinueTime}
                            className="mm-btn mm-btn-primary mm-btn-sm disabled:opacity-40"
                          >
                            Continue <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* STEP 4 — details */}
                  {step === 4 && (
                    <form ref={detailsFormRef} onSubmit={handleDetailsNext} noValidate className="mt-5 space-y-5">
                      <div>
                        <label htmlFor="customer-name" className="mb-1.5 block text-base font-semibold text-[var(--mm-text)]">
                          Full name
                        </label>
                        <input
                          id="customer-name"
                          type="text"
                          autoComplete="name"
                          placeholder="Your name"
                          value={customerName}
                          aria-invalid={!!fieldErrors.name}
                          onChange={(e) => {
                            setCustomerName(e.target.value);
                            setFieldErrors((p) => ({ ...p, name: undefined }));
                          }}
                          className="mm-input"
                        />
                        {fieldErrors.name && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{fieldErrors.name}</p>}
                      </div>

                      <div>
                        <label htmlFor="customer-mobile" className="mb-1.5 block text-base font-semibold text-[var(--mm-text)]">
                          Mobile number
                        </label>
                        <input
                          id="customer-mobile"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          placeholder="Mobile number; country code optional"
                          value={customerMobile}
                          aria-invalid={!!fieldErrors.mobile}
                          onChange={(e) => {
                            setCustomerMobile(e.target.value);
                            setFieldErrors((p) => ({ ...p, mobile: undefined }));
                          }}
                          className="mm-input"
                        />
                        {fieldErrors.mobile && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{fieldErrors.mobile}</p>}
                      </div>

                      <div className="rounded-lg border border-[var(--mm-line)] bg-[var(--mm-surface-2)] p-4">
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            id="booking-disclaimer"
                            type="checkbox"
                            checked={disclaimerAccepted}
                            onChange={(e) => {
                              setDisclaimerAccepted(e.target.checked);
                              setFieldErrors((p) => ({ ...p, disclaimer: undefined }));
                            }}
                            className="mt-1 h-5 w-5 shrink-0 accent-[#3b6bff]"
                          />
                          <span className="text-base leading-relaxed text-[var(--mm-text-dim)]">{store.settings.disclaimerText}</span>
                        </label>
                        {fieldErrors.disclaimer && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{fieldErrors.disclaimer}</p>}
                      </div>

                      {fieldErrors.sessions && <p role="alert" className="text-base font-medium text-red-700">{fieldErrors.sessions}</p>}

                      <div className="flex items-center justify-between gap-3">
                        <button type="button" onClick={() => go(3)} className="mm-btn mm-btn-ghost mm-btn-sm">
                          <ArrowLeft className="h-4 w-4" /> Back
                        </button>
                        <button type="submit" className="mm-btn mm-btn-primary mm-btn-sm">
                          Review booking <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </form>
                  )}

                  {/* STEP 5 — review + confirm */}
                  {step === 5 && (
                    <div className="mt-5 space-y-5">
                      <div className="space-y-3">
                        {enrichedCart.map((item, idx) => {
                          const conflict = conflictingIds.includes(item.draft.id);
                          return (
                            <div
                              key={item.draft.id}
                              className={`rounded-lg border p-4 ${conflict ? 'border-red-700 bg-red-50' : 'border-[var(--mm-line)] bg-[var(--mm-surface-2)]'}`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="mm-subtle text-sm">
                                    Session {idx + 1} · {item.stationName}
                                  </p>
                                  <p className="mm-display mt-0.5 text-2xl">{item.gameName}</p>
                                </div>
                                <p className="mm-display text-2xl">{formatCurrency(item.quote.sessionTotal, symbol)}</p>
                              </div>
                              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                                <div>
                                  <dt className="mm-subtle text-sm">Date</dt>
                                  <dd>{formatReadableDate(item.draft.date)}</dd>
                                </div>
                                <div>
                                  <dt className="mm-subtle text-sm">Time</dt>
                                  <dd className="whitespace-nowrap font-mono tabular-nums">
                                    {formatTimeRange12Hour(item.draft.startTime, item.draft.endTime)}
                                  </dd>
                                </div>
                              </dl>
                              <SessionCountdown
                                className="mt-3 border-t border-[var(--mm-line)] pt-3"
                                date={item.draft.date}
                                startTime={item.draft.startTime}
                                endTime={item.draft.endTime}
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-[var(--mm-accent)]/35 bg-[color-mix(in_srgb,var(--mm-accent)_8%,var(--mm-surface))] px-4 py-3">
                        <span className="text-sm font-semibold">Total to pay at the counter</span>
                        <span className="mm-display text-3xl">{formatCurrency(combinedTotal, symbol)}</span>
                      </div>

                      <p className="text-base text-[var(--mm-text-dim)]">
                        Booking for <strong className="text-[var(--mm-text)]">{customerName}</strong> · {customerMobile}
                      </p>

                      {checkoutErrors.length > 0 && (
                        <div role="alert" className="space-y-1 rounded-lg border border-red-700/40 bg-red-50 p-3 text-base text-red-800">
                          <div className="flex items-center gap-1.5 font-semibold text-red-900">
                            <ShieldAlert className="h-4 w-4" /> Could not complete the booking
                          </div>
                          {checkoutErrors.map((err, i) => (
                            <p key={i}>{err}</p>
                          ))}
                          <p className="pt-1 text-sm text-red-800">
                            Remove the highlighted session in the panel and choose another time.
                          </p>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3">
                        <button type="button" onClick={() => go(4)} className="mm-btn mm-btn-ghost mm-btn-sm">
                          <ArrowLeft className="h-4 w-4" /> Back
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmBooking}
                          disabled={celebrating || cartSessions.length === 0}
                          className="mm-btn mm-btn-primary mm-sheen disabled:opacity-50"
                        >
                          Confirm booking
                        </button>
                      </div>
                    </div>
                  )}
                </motion.section>
              </AnimatePresence>
            </div>

            {/* Running summary */}
            <aside className="mm-booking-summary lg:sticky lg:top-24 lg:col-span-4" aria-label="Your booking so far">
              <div className="mm-card p-5">
                <div className="flex items-center justify-between border-b border-[var(--mm-line)] pb-3">
                  <h2 className="mm-display text-2xl">Your booking</h2>
                  <span className="mm-subtle text-sm">
                    {enrichedCart.length} session{enrichedCart.length === 1 ? '' : 's'}
                  </span>
                </div>

                {step <= 3 && (
                  <dl className="mt-4 space-y-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="mm-subtle">Station</dt>
                      <dd className="text-right">{theme.title}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="mm-subtle">Game</dt>
                      <dd className="text-right">{step >= 2 && currentGame ? currentGame.name : '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="mm-subtle">Date</dt>
                      <dd className="text-right">{step >= 3 ? formatReadableDate(date) : '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="mm-subtle">Time</dt>
                      <dd className="whitespace-nowrap text-right font-mono tabular-nums">
                        {selectedStartTime && selectedEndTime ? formatTimeRange12Hour(selectedStartTime, selectedEndTime) : '—'}
                      </dd>
                    </div>
                    {currentQuote && (
                      <div className="flex justify-between gap-3 border-t border-[var(--mm-line)] pt-2">
                        <dt className="mm-subtle">This session</dt>
                        <dd className="font-semibold">{formatCurrency(currentQuote.sessionTotal, symbol)}</dd>
                      </div>
                    )}
                  </dl>
                )}

                {enrichedCart.length > 0 && (
                  <ul className="mt-4 space-y-2.5">
                    {enrichedCart.map((item) => (
                      <li
                        key={item.draft.id}
                        className={`rounded-lg border p-3 text-sm ${
                          conflictingIds.includes(item.draft.id) ? 'border-red-700 bg-red-50' : 'border-[var(--mm-line)] bg-[var(--mm-surface-2)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold">
                              {item.stationShortName} · {item.gameName}
                            </p>
                            <p className="mm-subtle mt-0.5 text-sm">
                              {formatReadableDate(item.draft.date)} ·{' '}
                              <span className="whitespace-nowrap font-mono tabular-nums">
                                {formatTimeRange12Hour(item.draft.startTime, item.draft.endTime)}
                              </span>
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="font-semibold">{formatCurrency(item.quote.sessionTotal, symbol)}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCartSession(item.draft.id)}
                              aria-label={`Remove session ${item.gameName}`}
                              className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-red-700 hover:text-red-900"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Remove
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {enrichedCart.length === 0 && step > 3 && (
                  <p className="mm-subtle mt-4 text-base">No sessions yet. Go back to pick a time.</p>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-[var(--mm-line)] pt-4">
                  <span className="text-base font-semibold text-[var(--mm-text-dim)]">Total</span>
                  <span className="mm-display text-3xl">
                    {formatCurrency(enrichedCart.length > 0 ? combinedTotal : currentQuote?.sessionTotal || 0, symbol)}
                  </span>
                </div>

                {step <= 3 && enrichedCart.length > 0 && step !== 3 && (
                  <button type="button" onClick={() => go(4)} className="mm-btn mm-btn-primary mm-btn-sm mt-4 w-full">
                    Continue to your details <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="mm-booking-mobile-bar">
                <div className="min-w-0">
                  <span className="mm-subtle block text-sm">Total</span>
                  <strong className="font-mono text-lg tabular-nums">
                    {formatCurrency(enrichedCart.length > 0 ? combinedTotal : currentQuote?.sessionTotal || 0, symbol)}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={handleMobileNext}
                  disabled={mobileNextDisabled}
                  className="mm-btn mm-btn-primary mm-btn-sm flex-1 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {mobileNextLabel} <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <AnimatePresence>{celebrating && <SuccessPulse />}</AnimatePresence>
    </CustomerLayout>
    </>
  );
};
