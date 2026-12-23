import { DailyReportSummary, GameCentreStore, StationId } from '../types/models';

export function calculateDailyReport(store: GameCentreStore, date: string): DailyReportSummary {
  const matchingBookings = store.bookings.filter((booking) =>
    booking.sessions.some((s) => s.date === date)
  );

  let confirmedBookings = 0;
  let completedBookings = 0;
  let cancelledBookings = 0;
  let totalSessions = 0;
  let totalRevenue = 0;
  let cancelledValue = 0;

  const stationMap = new Map<
    StationId,
    { stationId: StationId; stationName: string; sessionCount: number; revenue: number }
  >();
  for (const st of store.stations) {
    stationMap.set(st.id, {
      stationId: st.id,
      stationName: st.name,
      sessionCount: 0,
      revenue: 0,
    });
  }

  const gameMap = new Map<
    string,
    { gameId: string; gameName: string; stationName: string; sessionCount: number; revenue: number }
  >();

  for (const booking of matchingBookings) {
    const sessionsOnDate = booking.sessions.filter((s) => s.date === date);
    const dateValue = sessionsOnDate.reduce((sum, s) => sum + s.total, 0);

    if (booking.status === 'Confirmed') confirmedBookings += 1;
    else if (booking.status === 'Completed') completedBookings += 1;
    else if (booking.status === 'Cancelled') cancelledBookings += 1;

    if (booking.status === 'Cancelled') {
      cancelledValue += dateValue;
      continue;
    }

    totalRevenue += dateValue;

    for (const session of sessionsOnDate) {
      totalSessions += 1;

      const stEntry = stationMap.get(session.stationId);
      if (stEntry) {
        stEntry.sessionCount += 1;
        stEntry.revenue += session.total;
      }

      const existingGame = gameMap.get(session.gameId);
      if (existingGame) {
        existingGame.sessionCount += 1;
        existingGame.revenue += session.total;
      } else {
        gameMap.set(session.gameId, {
          gameId: session.gameId,
          gameName: session.gameName,
          stationName: session.stationName,
          sessionCount: 1,
          revenue: session.total,
        });
      }
    }
  }

  return {
    date,
    totalBookings: matchingBookings.length,
    confirmedBookings,
    completedBookings,
    cancelledBookings,
    totalSessions,
    totalRevenue,
    cancelledValue,
    revenueByStation: Array.from(stationMap.values()),
    revenueByGame: Array.from(gameMap.values()).sort((a, b) => b.revenue - a.revenue),
  };
}
