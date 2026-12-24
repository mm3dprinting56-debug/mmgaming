import React, { useMemo, useState } from 'react';
import {
  Edit3,
  Gamepad2,
  Image as ImageIcon,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { HorseLoadingIndicator } from '../../components/common/HorseLoadingIndicator';
import { useAppContext } from '../../context/StoreContext';
import { PosterVisual } from '../../components/common/PosterVisual';
import { StationIcon } from '../../components/common/StationIcon';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { StatusBanner, StatusNotice } from '../../components/admin/StatusBanner';
import { POSTER_PRESETS, PosterManagerModal } from '../../components/admin/PosterManagerModal';
import { Game, StationId } from '../../types/models';
import { processUploadedPosterFile } from '../../services/posterUploadService';
import { ASSET_PATHS } from '../../data/seedData';
import { formatCurrency, getDefaultPricePerHour, getGamePricePerHour } from '../../utils/priceCalculator';
import { isGameComingSoon } from '../../utils/gameStatus';

interface FieldErrors {
  name?: string;
  price?: string;
  poster?: string;
  general?: string;
}

export const AdminGamesPage: React.FC = () => {
  const { store, runAdminAction } = useAppContext();

  // Filter & Search state
  const [stationFilter, setStationFilter] = useState<'all' | StationId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'coming' | 'hidden'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [notice, setNotice] = useState<StatusNotice | null>(null);

  // Add New Game Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newStationId, setNewStationId] = useState<StationId>('ps4');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrice, setNewPrice] = useState(String(getDefaultPricePerHour(store.settings)));
  const [newEnabled, setNewEnabled] = useState(true);
  const [newStatus, setNewStatus] = useState<'Available' | 'Coming soon' | 'Hidden'>('Available');
  const [newVideoPath, setNewVideoPath] = useState('');
  const [newHighlights, setNewHighlights] = useState('');
  const [newDisplayOrder, setNewDisplayOrder] = useState('0');
  const [newPosterPath, setNewPosterPath] = useState<string>(ASSET_PATHS.posterRacingForza);
  const [newPosterLabel, setNewPosterLabel] = useState<string>('Forza Horizon — Coastal Supercar');
  const [uploadingAddPoster, setUploadingAddPoster] = useState(false);
  const [addErrors, setAddErrors] = useState<FieldErrors>({});

  // Edit Game Modal state
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editStatus, setEditStatus] = useState<'Available' | 'Coming soon' | 'Hidden'>('Available');
  const [editVideoPath, setEditVideoPath] = useState('');
  const [editHighlights, setEditHighlights] = useState('');
  const [editDisplayOrder, setEditDisplayOrder] = useState('0');
  const [editErrors, setEditErrors] = useState<FieldErrors>({});

  // Delete Confirmation Dialog state
  const [gameToDelete, setGameToDelete] = useState<Game | null>(null);

  // Poster Manager Modal state
  const [posterGameId, setPosterGameId] = useState<string | null>(null);

  const showNotice = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.games.filter((g) => {
      if (g.archived) return false;
      if (stationFilter !== 'all' && g.stationId !== stationFilter) return false;
      if (statusFilter === 'available' && (g.status !== 'Available' || isGameComingSoon(g) || !g.enabled)) return false;
      if (statusFilter === 'coming' && !isGameComingSoon(g)) return false;
      if (statusFilter === 'hidden' && g.status !== 'Hidden') return false;
      if (!q) return true;
      return g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q);
    });
  }, [store.games, stationFilter, statusFilter, searchQuery]);

  const openAddModal = () => {
    setNewName('');
    setNewDesc('');
    setNewPrice(String(getDefaultPricePerHour(store.settings)));
    setNewEnabled(true);
    setNewStatus('Available');
    setNewVideoPath('');
    setNewHighlights('');
    setNewDisplayOrder('0');
    setNewPosterPath(ASSET_PATHS.posterRacingForza);
    setNewPosterLabel('Built-in preset');
    setAddErrors({});
    setShowAddModal(true);
  };

  const handleAddPosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    setUploadingAddPoster(true);
    setAddErrors((prev) => ({ ...prev, poster: undefined }));
    try {
      const processed = await processUploadedPosterFile(file);
      if (!processed.ok) {
        setAddErrors((prev) => ({ ...prev, poster: processed.error }));
        return;
      }
      const result = await runAdminAction('uploadPoster', {
        fileName: file.name,
        dataUrl: processed.dataUrl,
      });
      if (typeof result.imagePath !== 'string') {
        throw new Error('The server did not return the uploaded poster URL.');
      }
      setNewPosterPath(result.imagePath);
      setNewPosterLabel(file.name);
    } catch (error) {
      setAddErrors((prev) => ({
        ...prev,
        poster: error instanceof Error ? error.message : 'Poster upload failed.',
      }));
    } finally {
      setUploadingAddPoster(false);
    }
  };

  const handleAddGameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: FieldErrors = {};
    if (!newName.trim()) {
      errs.name = 'Please enter a game title.';
    }
    const numericPrice = Number(newPrice);
    if (!newPrice.trim() || Number.isNaN(numericPrice) || numericPrice <= 0) {
      errs.price = 'Enter a valid price greater than 0.';
    }
    if (Object.keys(errs).length > 0) {
      setAddErrors(errs);
      return;
    }

    try {
      await runAdminAction('addGame', {
        stationId: newStationId,
        name: newName,
        description: newDesc.trim() || `Play ${newName.trim()} on our dedicated gaming setup.`,
        pricePerHour: numericPrice,
        enabled: newEnabled,
        status: newStatus,
        comingSoon: newStatus === 'Coming soon',
        highlights: newHighlights.split(',').map((v) => v.trim()).filter(Boolean),
        videoPath: newVideoPath.trim(),
        displayOrder: Number(newDisplayOrder) || 0,
        posterImagePath: newPosterPath,
      });
    } catch (error) {
      setAddErrors({ general: error instanceof Error ? error.message : 'Could not add the game.' });
      return;
    }

    const addedName = newName.trim();
    setShowAddModal(false);
    showNotice(`Added "${addedName}" and synchronized it with the Customer Website.`);
  };

  const openEditModal = (game: Game) => {
    setEditingGame(game);
    setEditName(game.name);
    setEditDesc(game.description);
    setEditPrice(String(getGamePricePerHour(game)));
    setEditStatus(
      isGameComingSoon(game)
        ? 'Coming soon'
        : game.status || (game.enabled ? 'Available' : 'Hidden')
    );
    setEditVideoPath(game.videoPath || '');
    setEditHighlights((game.highlights || []).join(', '));
    setEditDisplayOrder(String(game.displayOrder || 0));
    setEditErrors({});
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGame) return;

    const errs: FieldErrors = {};
    if (!editName.trim()) {
      errs.name = 'Game title cannot be empty.';
    }
    const numericPrice = Number(editPrice);
    if (!editPrice.trim() || Number.isNaN(numericPrice) || numericPrice <= 0) {
      errs.price = 'Price per hour must be greater than 0.';
    }
    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      return;
    }

    try {
      await runAdminAction('updateGame', {
        gameId: editingGame.id,
        name: editName,
        description: editDesc,
        pricePerHour: numericPrice,
        status: editStatus,
        enabled: editStatus !== 'Hidden',
        comingSoon: editStatus === 'Coming soon',
        videoPath: editVideoPath.trim(),
        highlights: editHighlights.split(',').map((v) => v.trim()).filter(Boolean),
        displayOrder: Number(editDisplayOrder) || 0,
      });
    } catch (error) {
      setEditErrors({ general: error instanceof Error ? error.message : 'Could not save game changes.' });
      return;
    }

    const updatedTitle = editName.trim();
    setEditingGame(null);
    showNotice(`Saved changes for "${updatedTitle}" and updated the Customer Website.`);
  };

  const handleConfirmDeleteGame = async () => {
    if (!gameToDelete) return;
    try {
      await runAdminAction('deleteGame', { gameId: gameToDelete.id });
      const hasBookings = store.bookings.some((b) => b.sessions.some((s) => s.gameId === gameToDelete.id));
      showNotice(
        hasBookings
          ? `Archived "${gameToDelete.name}" because it has booking history. It is hidden from customers and the admin list.`
          : `Deleted "${gameToDelete.name}" from the live catalogue.`
      );
      if (posterGameId === gameToDelete.id) setPosterGameId(null);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not remove the game.', 'error');
    }
    setGameToDelete(null);
  };

  const activePosterGame = posterGameId
    ? store.games.find((g) => g.id === posterGameId) || null
    : null;
  const activePosterStation = activePosterGame
    ? store.stations.find((s) => s.id === activePosterGame.stationId) || null
    : null;
  const activeGamePosters = useMemo(() => {
    if (!activePosterGame) return [];
    return store.posters
      .filter((p) => p.gameId === activePosterGame.id)
      .sort((a, b) => a.order - b.order);
  }, [store.posters, activePosterGame]);

  return (
    <AdminLayout
      title="Games & Posters"
      subtitle="Add games, edit prices, upload posters, and control what customers can book"
      headerAction={
        <button
          type="button"
          onClick={openAddModal}
          className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add New Game</span>
        </button>
      }
    >
      <div className="space-y-6">
        <StatusBanner notice={notice} onDismiss={() => setNotice(null)} />

        {/* Search & Station / Status Filter Toolbar */}
        <section className="admin-surface rounded-xl p-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-7 relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9381a8]"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search games"
                placeholder="Search games by title or description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input-vice w-full rounded-md py-2 pl-9 pr-3 text-sm"
              />
            </div>

            <div className="md:col-span-5 flex items-center gap-2">
              <select
                aria-label="Filter by availability status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'available' | 'coming' | 'hidden')}
                className="input-vice flex-1 rounded-md px-3 py-2 text-sm"
              >
                <option value="all">All Statuses ({store.games.length})</option>
                <option value="available">Available ({store.games.filter((g) => g.status === 'Available' && !isGameComingSoon(g) && g.enabled).length})</option>
                <option value="coming">Coming soon ({store.games.filter(isGameComingSoon).length})</option>
                <option value="hidden">Hidden ({store.games.filter((g) => g.status === 'Hidden').length})</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-3">
            <button
              type="button"
              onClick={() => setStationFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                stationFilter === 'all' ? 'tile-vice-active' : 'tile-vice'
              }`}
            >
              All Screens ({store.games.length})
            </button>
            {store.stations.map((st) => {
              const count = store.games.filter((g) => g.stationId === st.id).length;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStationFilter(st.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    stationFilter === st.id ? 'tile-vice-active' : 'tile-vice'
                  }`}
                >
                  <StationIcon stationId={st.id} className="h-3.5 w-3.5" />
                  <span>
                    {st.shortName} ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Games Catalogue Grid */}
        {filteredGames.length === 0 ? (
          <div className="admin-surface rounded-xl p-10 text-center space-y-3">
            <Gamepad2 className="mx-auto h-8 w-8 text-[#9d8cb5]" aria-hidden="true" />
            <p className="text-sm font-semibold text-white">No games match your filters.</p>
            <p className="text-xs text-[#cbbcd9]">
              Try clearing your search or switch back to All Screens.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStationFilter('all');
                setStatusFilter('all');
              }}
              className="btn-vice-secondary rounded-md px-4 py-2 text-xs font-semibold"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="admin-games-list grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredGames.map((game) => {
              const station = store.stations.find((s) => s.id === game.stationId)!;
              const gamePosters = store.posters
                .filter((p) => p.gameId === game.id)
                .sort((a, b) => a.order - b.order);
              const primaryPoster = gamePosters[0];

              return (
                <article
                  key={game.id}
                  data-testid={`admin-game-card-${game.id}`}
                  className={`admin-surface rounded-xl overflow-hidden flex flex-col justify-between ${
                    game.enabled ? '' : 'opacity-80'
                  }`}
                >
                  <div>
                    {/* 16:9 Primary Poster Preview */}
                    <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/10 bg-[#0b0514]">
                      <PosterVisual
                        imagePath={primaryPoster?.imagePath || ''}
                        title={game.name}
                        alt={game.name}
                      />
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent"
                        aria-hidden="true"
                      />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                          <StationIcon stationId={station.id} className="h-3.5 w-3.5" />
                          <span>{station.shortName}</span>
                        </span>
                        <span className="font-mono-tabular text-[11px] font-semibold text-[#f3e8ff]">
                          {gamePosters.length} poster{gamePosters.length === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>

                    {/* Details */}
                    <div className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="flex items-center gap-2 font-display text-xl font-bold text-white leading-tight truncate">
                          <span className="truncate">{game.name}</span>
                          {isGameComingSoon(game) && (
                            <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-1 text-[11px] font-bold text-amber-200">
                              Coming soon
                            </span>
                          )}
                        </h3>
                        <span className="font-mono-tabular text-sm font-bold text-pink-300 whitespace-nowrap shrink-0">
                          {formatCurrency(getGamePricePerHour(game), store.settings.currencySymbol)} / 1 hr
                        </span>
                      </div>
                      <p className="text-xs text-[#cbbcd9] line-clamp-2 leading-relaxed">
                        {game.description}
                      </p>
                    </div>
                  </div>

                  {/* Card Action Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0f071c] px-3.5 py-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(game)}
                        className="btn-vice-secondary inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPosterGameId(game.id)}
                        className="btn-vice-accent inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                      >
                        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Posters ({gamePosters.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setGameToDelete(game)}
                        aria-label={`Delete ${game.name}`}
                        title={`Delete ${game.name}`}
                        className="btn-vice-danger inline-flex items-center justify-center rounded-md p-1.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          game.enabled ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {game.enabled ? 'Live' : 'Hidden'}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={game.enabled}
                        aria-label={`Enable or disable ${game.name}`}
                        onClick={() => {
                          void runAdminAction('toggleGameEnabled', { gameId: game.id })
                            .then(() => showNotice(
                              `${game.name} is now ${!game.enabled ? 'Live' : 'Hidden'} on the Customer Website.`
                            ))
                            .catch((error: unknown) =>
                              showNotice(error instanceof Error ? error.message : 'Could not update the game.', 'error')
                            );
                        }}
                        className={`relative inline-flex h-5 w-10 items-center rounded-full border transition-colors ${
                          game.enabled
                            ? 'border-emerald-400/70 bg-emerald-600'
                            : 'border-white/20 bg-white/10'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            game.enabled ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                      <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                        <span>Coming soon</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isGameComingSoon(game)}
                          aria-label={`Toggle coming-soon status for ${game.name}`}
                          onClick={() => {
                            const next = !isGameComingSoon(game);
                            void runAdminAction('updateGame', {
                              gameId: game.id,
                              comingSoon: next,
                            })
                              .then(() => showNotice(
                                `${game.name} ${next ? 'marked coming soon' : 'made available for booking'}.`
                              ))
                              .catch((error: unknown) =>
                                showNotice(error instanceof Error ? error.message : 'Could not update the game.', 'error')
                              );
                          }}
                          className={`relative inline-flex h-5 w-10 items-center rounded-full border transition-colors ${
                            isGameComingSoon(game)
                              ? 'border-amber-400/70 bg-amber-600'
                              : 'border-white/20 bg-white/10'
                          }`}
                        >
                          <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${isGameComingSoon(game) ? 'translate-x-5' : 'translate-x-1'}`} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* ADD NEW GAME MODAL */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/80 p-3 sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-game-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddModal(false);
          }}
        >
          <form
            onSubmit={handleAddGameSubmit}
            noValidate
            className="flex max-h-[calc(100dvh-1.5rem)] min-h-0 w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-pink-500/35 bg-[#140a24] sm:max-h-[calc(100dvh-2.5rem)]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2
                  id="add-game-modal-title"
                  className="font-display text-xl font-bold uppercase tracking-wide text-white"
                >
                  Add New Game
                </h2>
                <p className="text-xs text-[#cbbcd9]">
                  Assign a screen, set the hourly price, and preview the poster before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close add game modal"
                className="btn-vice-ghost rounded-md p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 space-y-4">
              {addErrors.general && (
                <StatusBanner notice={{ type: 'error', text: addErrors.general }} />
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="add-game-station"
                    className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
                  >
                    Gaming Screen
                  </label>
                  <select
                    id="add-game-station"
                    value={newStationId}
                    onChange={(e) => setNewStationId(e.target.value as StationId)}
                    className="input-vice w-full rounded-md px-3 py-2.5 text-sm"
                  >
                    {store.stations.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="add-game-price"
                    className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
                  >
                    Price per Hour ({store.settings.currencySymbol}) *
                  </label>
                  <input
                    id="add-game-price"
                    type="number"
                    min={10}
                    step={10}
                    placeholder="e.g., 150"
                    value={newPrice}
                    onChange={(e) => {
                      setNewPrice(e.target.value);
                      if (addErrors.price) setAddErrors((p) => ({ ...p, price: undefined }));
                    }}
                    className={`input-vice w-full rounded-md px-3 py-2.5 font-mono-tabular text-sm ${
                      addErrors.price ? 'input-vice-error' : ''
                    }`}
                  />
                  {addErrors.price && (
                    <p className="mt-1 text-xs text-rose-300" role="alert">
                      {addErrors.price}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="add-game-name"
                    className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
                  >
                    Game Title *
                  </label>
                  <input
                    id="add-game-name"
                    type="text"
                    placeholder="e.g., Gran Turismo 7"
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      if (addErrors.name) setAddErrors((p) => ({ ...p, name: undefined }));
                    }}
                    className={`input-vice w-full rounded-md px-3 py-2.5 text-sm ${
                      addErrors.name ? 'input-vice-error' : ''
                    }`}
                  />
                  {addErrors.name && (
                    <p className="mt-1 text-xs text-rose-300" role="alert">
                      {addErrors.name}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="add-game-desc"
                    className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
                  >
                    Short Description (Shown to customers)
                  </label>
                  <input
                    id="add-game-desc"
                    type="text"
                    placeholder="e.g., Realistic motorsport racing on wheel & pedal setup"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    className="input-vice w-full rounded-md px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="add-game-status" className="block text-xs font-semibold text-[#d9cce8] mb-1.5">Status</label>
                  <select id="add-game-status" value={newStatus} onChange={(e) => setNewStatus(e.target.value as 'Available' | 'Coming soon' | 'Hidden')} className="input-vice w-full rounded-md px-3 py-2.5 text-sm">
                    <option>Available</option><option>Coming soon</option><option>Hidden</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="add-game-order" className="block text-xs font-semibold text-[#d9cce8] mb-1.5">Display order</label>
                  <input id="add-game-order" type="number" min={0} value={newDisplayOrder} onChange={(e) => setNewDisplayOrder(e.target.value)} className="input-vice w-full rounded-md px-3 py-2.5 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="add-game-highlights" className="block text-xs font-semibold text-[#d9cce8] mb-1.5">Gameplay highlights (comma separated)</label>
                  <input id="add-game-highlights" value={newHighlights} onChange={(e) => setNewHighlights(e.target.value)} placeholder="4K, Multiplayer, Wheel support" className="input-vice w-full rounded-md px-3 py-2.5 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="add-game-video" className="block text-xs font-semibold text-[#d9cce8] mb-1.5">Optional video path or URL</label>
                  <input id="add-game-video" value={newVideoPath} onChange={(e) => setNewVideoPath(e.target.value)} placeholder="/media/games/game.mp4 or https://..." className="input-vice w-full rounded-md px-3 py-2.5 text-sm" />
                </div>
              </div>

              {/* Poster Selection + Live Preview */}
              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#d9cce8]">Poster Image</span>
                  <span className="text-[11px] text-[#9d8cb5]">{newPosterLabel}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-5 aspect-[16/9] overflow-hidden rounded-lg border border-white/15 bg-[#0b0514]">
                    <PosterVisual
                      imagePath={newPosterPath}
                      title={newName || 'New Game'}
                      alt="New game poster preview"
                    />
                  </div>
                  <div className="sm:col-span-7 space-y-2.5">
                    <label className="btn-vice-accent inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold">
                      {uploadingAddPoster ? (
                        <HorseLoadingIndicator className="h-3.5 w-3.5" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {uploadingAddPoster ? 'Optimizing image...' : 'Upload Poster from Device'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="sr-only"
                        onChange={(e) => void handleAddPosterUpload(e)}
                      />
                    </label>

                    <select
                      aria-label="Choose built-in artwork for new game"
                      value={
                        POSTER_PRESETS.some((p) => p.value === newPosterPath) ? newPosterPath : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) {
                          const found = POSTER_PRESETS.find((p) => p.value === e.target.value);
                          setNewPosterPath(e.target.value);
                          setNewPosterLabel(found?.label || 'Built-in preset');
                          setAddErrors((p) => ({ ...p, poster: undefined }));
                        }
                      }}
                      className="input-vice w-full rounded-md px-3 py-2 text-xs"
                    >
                      <option value="">Or pick built-in artwork...</option>
                      {POSTER_PRESETS.map((pr) => (
                        <option key={pr.value} value={pr.value}>
                          {pr.label}
                        </option>
                      ))}
                    </select>

                    {addErrors.poster && (
                      <p className="text-xs text-rose-300" role="alert">
                        {addErrors.poster}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#e2d6f0] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={newEnabled}
                  onChange={(e) => setNewEnabled(e.target.checked)}
                  className="h-4 w-4 accent-pink-500"
                />
                <span>Make this game live on the Customer Website immediately</span>
              </label>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-white/10 bg-[#10071d] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="btn-vice-secondary rounded-md px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingAddPoster}
                className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-5 py-2 text-xs font-bold disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save New Game</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT GAME MODAL */}
      {editingGame && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/80 p-3 sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-game-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingGame(null);
          }}
        >
          <form
            onSubmit={handleEditSubmit}
            noValidate
            className="flex max-h-[calc(100dvh-1.5rem)] min-h-0 w-full max-w-lg flex-col overflow-hidden rounded-xl border border-pink-500/35 bg-[#140a24] sm:max-h-[calc(100dvh-2.5rem)]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2
                  id="edit-game-modal-title"
                  className="font-display text-xl font-bold uppercase tracking-wide text-white"
                >
                  Edit Game Details
                </h2>
                <p className="text-xs text-[#cbbcd9]">
                  Updates reflect immediately on the Customer Website and Booking checkout.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                aria-label="Close edit game modal"
                className="btn-vice-ghost rounded-md p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 space-y-4">
              {editErrors.general && (
                <StatusBanner notice={{ type: 'error', text: editErrors.general }} />
              )}

              <div>
                <label
                  htmlFor="edit-game-name"
                  className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
                >
                  Game Title *
                </label>
                <input
                  id="edit-game-name"
                  type="text"
                  aria-label={`Edit name for ${editingGame.name}`}
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (editErrors.name) setEditErrors((p) => ({ ...p, name: undefined }));
                  }}
                  className={`input-vice w-full rounded-md px-3 py-2.5 text-sm ${
                    editErrors.name ? 'input-vice-error' : ''
                  }`}
                />
                {editErrors.name && (
                  <p className="mt-1 text-xs text-rose-300" role="alert">
                    {editErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-game-price"
                  className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
                >
                  Price per Hour ({store.settings.currencySymbol}) *
                </label>
                <input
                  id="edit-game-price"
                  type="number"
                  min={10}
                  step={10}
                  aria-label={`Edit price for ${editingGame.name}`}
                  value={editPrice}
                  onChange={(e) => {
                    setEditPrice(e.target.value);
                    if (editErrors.price) setEditErrors((p) => ({ ...p, price: undefined }));
                  }}
                  className={`input-vice w-full rounded-md px-3 py-2.5 font-mono-tabular text-sm ${
                    editErrors.price ? 'input-vice-error' : ''
                  }`}
                />
                {editErrors.price && (
                  <p className="mt-1 text-xs text-rose-300" role="alert">
                    {editErrors.price}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-game-desc"
                  className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
                >
                  Short Description
                </label>
                <textarea
                  id="edit-game-desc"
                  rows={3}
                  aria-label={`Edit description for ${editingGame.name}`}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="input-vice w-full rounded-md px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-game-status" className="block text-xs font-semibold text-[#d9cce8] mb-1.5">Status</label>
                <select id="edit-game-status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as 'Available' | 'Coming soon' | 'Hidden')} className="input-vice w-full rounded-md px-3 py-2.5 text-sm">
                  <option>Available</option><option>Coming soon</option><option>Hidden</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-game-order" className="block text-xs font-semibold text-[#d9cce8] mb-1.5">Display order</label>
                <input id="edit-game-order" type="number" min={0} value={editDisplayOrder} onChange={(e) => setEditDisplayOrder(e.target.value)} className="input-vice w-full rounded-md px-3 py-2.5 text-sm" />
              </div>
              <div>
                <label htmlFor="edit-game-highlights" className="block text-xs font-semibold text-[#d9cce8] mb-1.5">Gameplay highlights</label>
                <input id="edit-game-highlights" value={editHighlights} onChange={(e) => setEditHighlights(e.target.value)} className="input-vice w-full rounded-md px-3 py-2.5 text-sm" />
              </div>
              <div>
                <label htmlFor="edit-game-video" className="block text-xs font-semibold text-[#d9cce8] mb-1.5">Optional video path or URL</label>
                <input id="edit-game-video" value={editVideoPath} onChange={(e) => setEditVideoPath(e.target.value)} className="input-vice w-full rounded-md px-3 py-2.5 text-sm" />
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-white/10 bg-[#10071d] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                className="btn-vice-secondary rounded-md px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-5 py-2 text-xs font-bold"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* POSTER MANAGER MODAL */}
      {activePosterGame && activePosterStation && (
        <PosterManagerModal
          game={activePosterGame}
          station={activePosterStation}
          posters={activeGamePosters}
          onClose={() => setPosterGameId(null)}
        />
      )}

      {/* DELETE GAME CONFIRMATION DIALOG */}
      <ConfirmDialog
        open={Boolean(gameToDelete)}
        title="Delete Game?"
        description={
          gameToDelete
            ? `Are you sure you want to permanently remove "${gameToDelete.name}" from the live catalogue?`
            : ''
        }
        detail="This removes the game and its posters from the Customer Website. Past customer bookings and revenue reports remain completely safe."
        confirmLabel="Yes, Delete Game"
        cancelLabel="Cancel"
        tone="danger"
        onConfirm={handleConfirmDeleteGame}
        onCancel={() => setGameToDelete(null)}
      />
    </AdminLayout>
  );
};
