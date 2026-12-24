import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Game, Poster, Station } from '../../types/models';
import { useAppContext } from '../../context/StoreContext';
import { PosterVisual } from '../common/PosterVisual';
import { HorseLoadingIndicator } from '../common/HorseLoadingIndicator';
import { ConfirmDialog } from './ConfirmDialog';
import { StatusBanner, StatusNotice } from './StatusBanner';
import { processUploadedPosterFile } from '../../services/posterUploadService';
import { ASSET_PATHS } from '../../data/seedData';

export const POSTER_PRESETS = [
  { label: 'GTA 6 — Vice Sunset Duo', value: ASSET_PATHS.posterGta6Sunset },
  { label: 'GTA 6 — Vice City Skyline', value: ASSET_PATHS.heroViceBackdrop },
  { label: 'JCB Sand — Wheel Loader Quarry', value: ASSET_PATHS.posterJcbSand },
  { label: 'JCB Sand — Sunset Excavator', value: ASSET_PATHS.posterJcbQuarrySunset },
  { label: 'GTA 5 — Los Santos Coastal', value: ASSET_PATHS.posterGta5Santos },
  { label: 'God of War 3 — Mythic Warrior', value: ASSET_PATHS.posterPs4Warrior },
  { label: 'Spider-Man 3 — Skyline Action', value: ASSET_PATHS.posterSpidermanCity },
  { label: 'WWE 2025 — Main Event Arena', value: ASSET_PATHS.posterWweArena },
  { label: 'Forza Horizon — Coastal Supercar', value: ASSET_PATHS.posterRacingForza },
  { label: 'Euro Truck Sim 2 — Alpine Freight', value: ASSET_PATHS.posterEuroTruck },
  { label: 'Assetto Corsa — Wet Chicane GT3', value: ASSET_PATHS.posterAssettoTrack },
];

interface PosterManagerModalProps {
  game: Game;
  station: Station;
  posters: Poster[];
  onClose: () => void;
}

export const PosterManagerModal: React.FC<PosterManagerModalProps> = ({
  game,
  station,
  posters,
  onClose,
}) => {
  const { runAdminAction } = useAppContext();
  const isSharedCarousel = station.posterRule !== 'carousel-3';

  const [notice, setNotice] = useState<StatusNotice | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Staged "Add New Poster" preview state (preview BEFORE saving!)
  const [stagedImagePath, setStagedImagePath] = useState<string>('');
  const [stagedFileName, setStagedFileName] = useState<string>('');
  const [stagedMeta, setStagedMeta] = useState<string>('');
  const [stagedCaption, setStagedCaption] = useState<string>('');
  const [makePrimaryOnAdd, setMakePrimaryOnAdd] = useState<boolean>(isSharedCarousel);
  const [captionError, setCaptionError] = useState<string>('');

  // Confirm delete poster dialog
  const [posterToDelete, setPosterToDelete] = useState<Poster | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !posterToDelete) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, posterToDelete]);

  const showNotice = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  const processFile = async (
    file: File,
    key: string,
    onReady: (dataUrl: string, fileName: string, metaLabel: string) => Promise<void> | void
  ) => {
    setUploadingKey(key);
    setNotice({ type: 'info', text: `Optimizing "${file.name}" for crisp display...` });
    try {
      const result = await processUploadedPosterFile(file);
      if (!result.ok) {
        showNotice(result.error, 'error');
        return;
      }
      const kb = Math.max(1, Math.round(result.byteEstimate / 1024));
      const metaLabel = `${result.width} × ${result.height}px · ~${kb} KB`;
      await onReady(result.dataUrl, file.name, metaLabel);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Poster update failed.', 'error');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleReplaceFileChange = (e: React.ChangeEvent<HTMLInputElement>, poster: Poster) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    void processFile(file, poster.id, async (dataUrl, fileName, metaLabel) => {
      const upload = await runAdminAction('uploadPoster', {
        fileName,
        dataUrl,
      });
      if (typeof upload.imagePath !== 'string') {
        throw new Error('The server did not return the uploaded poster URL.');
      }
      await runAdminAction('replacePoster', {
        posterId: poster.id,
        imagePath: upload.imagePath,
      });
      showNotice(
        `Uploaded "${fileName}" (${metaLabel}) and updated the Customer Website immediately.`
      );
    });
  };

  const handleStageNewFile = (file: File) => {
    void processFile(file, 'add-new', (dataUrl, fileName, metaLabel) => {
      setStagedImagePath(dataUrl);
      setStagedFileName(fileName);
      setStagedMeta(metaLabel);
      if (!stagedCaption.trim()) {
        setStagedCaption(fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
      }
      setCaptionError('');
      showNotice(
        `Preview ready for "${fileName}" (${metaLabel}). Review the preview below, then click "Save & Publish Poster".`,
        'info'
      );
    });
  };

  const handleAddFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    handleStageNewFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleStageNewFile(file);
    }
  };

  const handlePublishNewPoster = async () => {
    setCaptionError('');
    if (!stagedImagePath) {
      setCaptionError('Please upload an image or pick built-in artwork first.');
      return;
    }

    setUploadingKey('add-new');
    try {
      let imagePath = stagedImagePath;
      if (stagedImagePath.startsWith('data:image/')) {
        const upload = await runAdminAction('uploadPoster', {
          fileName: stagedFileName || 'poster',
          dataUrl: stagedImagePath,
        });
        if (typeof upload.imagePath !== 'string') {
          throw new Error('The server did not return the uploaded poster URL.');
        }
        imagePath = upload.imagePath;
      }
      await runAdminAction('addPoster', {
        gameId: game.id,
        stationId: game.stationId,
        title: game.name,
        subtitle:
          stagedCaption.trim() ||
          (stagedFileName ? stagedFileName.replace(/\.[^.]+$/, '') : `Slide ${posters.length + 1}`),
        imagePath,
        makePrimary: makePrimaryOnAdd,
      });
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not publish the poster.', 'error');
      return;
    } finally {
      setUploadingKey(null);
    }

    setStagedImagePath('');
    setStagedFileName('');
    setStagedMeta('');
    setStagedCaption('');
    showNotice(
      makePrimaryOnAdd
        ? 'New poster saved and published as the Main (#1) poster on the Customer Website.'
        : 'New poster added to the carousel and synchronized with the Customer Website.'
    );
  };

  const handleConfirmDeletePoster = async () => {
    if (!posterToDelete) return;
    try {
      await runAdminAction('removePoster', { posterId: posterToDelete.id });
      showNotice('Poster deleted and Customer Website updated.');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not remove the poster.', 'error');
    }
    setPosterToDelete(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="poster-manager-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !posterToDelete) onClose();
      }}
    >
      <div className="flex max-h-[calc(100dvh-1.5rem)] min-h-0 w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-pink-500/35 bg-[#140a24] sm:max-h-[calc(100dvh-2.5rem)]">
        {/* Modal Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="poster-manager-title"
              className="font-display text-xl font-bold uppercase tracking-wide text-white truncate"
            >
              Poster Manager — {game.name}
            </h2>
            <p className="mt-1 text-xs text-[#cbbcd9]">
              {isSharedCarousel
                ? `${station.name} · Poster #1 (Primary) is displayed for this game in the customer carousel.`
                : `${station.name} · Customers see all posters in order (#1 first). Reorder, replace, or upload new artwork anytime.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close poster manager"
            className="btn-vice-ghost rounded-md p-1.5 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 space-y-6">
          <StatusBanner notice={notice} onDismiss={() => setNotice(null)} />

          {/* SECTION 1: Active Posters */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-pink-300">
                Current Posters ({posters.length})
              </h3>
              <span className="text-xs text-[#9d8cb5]">
                Changes sync immediately to the Customer Website
              </span>
            </div>

            <div className="space-y-3">
              {posters.map((poster, index) => {
                const isPrimary = index === 0;
                const isCustomUpload = !POSTER_PRESETS.some((preset) => preset.value === poster.imagePath);
                const isUploadingThis = uploadingKey === poster.id;

                return (
                  <div
                    key={poster.id}
                    data-testid={`poster-row-${index}`}
                    className={`rounded-xl border p-3.5 sm:p-4 flex flex-col md:flex-row gap-4 ${
                      isPrimary
                        ? 'border-pink-500/45 bg-[#1b0e32]'
                        : 'border-white/10 bg-[#0f071c]'
                    }`}
                  >
                    {/* Crisp 16:9 Thumbnail */}
                    <div className="relative aspect-[16/9] w-full md:w-52 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-[#0b0514]">
                      <PosterVisual
                        imagePath={poster.imagePath}
                        title={poster.title}
                        alt={poster.title}
                        focalStyle={poster.focalStyle}
                      />
                      <span
                        className={`absolute left-2 top-2 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          isPrimary
                            ? 'bg-[#e1267f] text-white'
                            : 'bg-black/80 text-white/90 border border-white/15'
                        }`}
                      >
                        {isPrimary ? '#1 Primary' : `#${index + 1}`}
                      </span>
                    </div>

                    {/* Poster Details & Clear Controls */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {poster.subtitle || poster.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[#a996be]">
                            {isPrimary ? 'Shown first on Customer Website' : `Slide #${index + 1}`} ·{' '}
                            {isCustomUpload ? 'Custom uploaded image' : 'Built-in artwork'}
                          </p>
                        </div>

                        {/* Ordering + Primary + Delete Buttons */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {!isPrimary && (
                            <button
                              type="button"
                              onClick={() => {
                                void runAdminAction('setPrimaryPoster', { posterId: poster.id })
                                  .then(() => showNotice(
                                    `"${poster.subtitle || poster.title}" is now the Primary (#1) poster.`
                                  ))
                                  .catch((error: unknown) =>
                                    showNotice(error instanceof Error ? error.message : 'Could not set the primary poster.', 'error')
                                  );
                              }}
                              aria-label={`Set poster ${index + 1} as primary`}
                              className="btn-vice-accent inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                            >
                              <Star className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Set Primary</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => {
                              void runAdminAction('reorderPoster', {
                                posterId: poster.id,
                                direction: 'up',
                              }).catch((error: unknown) =>
                                showNotice(error instanceof Error ? error.message : 'Could not reorder posters.', 'error')
                              );
                            }}
                            aria-label={`Move poster ${index + 1} up`}
                            title="Move up"
                            className="btn-vice-secondary inline-flex items-center justify-center rounded-md p-1.5 disabled:opacity-35"
                          >
                            <ArrowUp className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={index === posters.length - 1}
                            onClick={() => {
                              void runAdminAction('reorderPoster', {
                                posterId: poster.id,
                                direction: 'down',
                              }).catch((error: unknown) =>
                                showNotice(error instanceof Error ? error.message : 'Could not reorder posters.', 'error')
                              );
                            }}
                            aria-label={`Move poster ${index + 1} down`}
                            title="Move down"
                            className="btn-vice-secondary inline-flex items-center justify-center rounded-md p-1.5 disabled:opacity-35"
                          >
                            <ArrowDown className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={posters.length <= 1}
                            onClick={() => setPosterToDelete(poster)}
                            aria-label={`Remove poster ${poster.subtitle || poster.title}`}
                            title={
                              posters.length <= 1
                                ? 'At least one poster is required'
                                : 'Delete poster'
                            }
                            className="btn-vice-danger inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold disabled:opacity-35"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>

                      {/* Replace Artwork Row */}
                      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                        <label className="btn-vice-primary inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold whitespace-nowrap">
                          {isUploadingThis ? (
                            <HorseLoadingIndicator className="h-3.5 w-3.5" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{isUploadingThis ? 'Uploading...' : 'Replace Image'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/avif"
                            data-testid={`replace-poster-file-${index}`}
                            className="sr-only"
                            onChange={(e) => handleReplaceFileChange(e, poster)}
                          />
                        </label>

                        <select
                          aria-label={`Choose built-in artwork for poster ${index + 1}`}
                          value={
                            POSTER_PRESETS.some((p) => p.value === poster.imagePath)
                              ? poster.imagePath
                              : ''
                          }
                          onChange={(e) => {
                            if (e.target.value) {
                              void runAdminAction('replacePoster', {
                                posterId: poster.id,
                                imagePath: e.target.value,
                              })
                                .then(() => showNotice('Poster updated with built-in artwork.'))
                                .catch((error: unknown) =>
                                  showNotice(error instanceof Error ? error.message : 'Could not update the poster.', 'error')
                                );
                            }
                          }}
                          className="input-vice flex-1 min-w-[180px] rounded-md px-3 py-2 text-xs"
                        >
                          <option value="">
                            {isCustomUpload
                              ? 'Using custom uploaded image'
                              : 'Or choose built-in artwork...'}
                          </option>
                          {POSTER_PRESETS.map((pr) => (
                            <option key={pr.value} value={pr.value}>
                              {pr.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* SECTION 2: Add New Poster with Preview Before Saving */}
          <section className="rounded-xl border border-pink-500/30 bg-[#190c2e] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                  Add a New Poster
                </h3>
                <p className="text-xs text-[#cbbcd9] mt-0.5">
                  Upload from your device or pick built-in artwork, preview it, then publish.
                </p>
              </div>
              <span className="text-xs text-[#a996be]">JPG, PNG, WebP, AVIF · Max 10 MB</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left: Dropzone / File Upload + Live Preview */}
              <div className="lg:col-span-6 space-y-2.5">
                {stagedImagePath ? (
                  <div className="space-y-2">
                    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-pink-500/50 bg-[#0b0514]">
                      <PosterVisual
                        imagePath={stagedImagePath}
                        title={stagedCaption || game.name}
                        alt="New poster preview"
                      />
                      <span className="absolute left-2 top-2 rounded bg-black/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-400/40">
                        Preview Ready
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#cbbcd9]">
                      <span className="truncate">
                        {stagedFileName || 'Built-in artwork'}
                        {stagedMeta ? ` · ${stagedMeta}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setStagedImagePath('');
                          setStagedFileName('');
                          setStagedMeta('');
                        }}
                        className="btn-vice-ghost rounded px-2 py-1 text-xs font-semibold text-rose-300 whitespace-nowrap"
                      >
                        Clear Preview
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-7 text-center transition-colors ${
                      isDragging
                        ? 'border-pink-400 bg-pink-500/15'
                        : 'border-white/20 bg-[#0f071c] hover:border-pink-400/60'
                    }`}
                  >
                    {uploadingKey === 'add-new' ? (
                      <HorseLoadingIndicator className="mb-2 h-7 w-7" />
                    ) : (
                      <ImageIcon className="h-7 w-7 text-pink-300 mb-2" aria-hidden="true" />
                    )}
                    <p className="text-xs font-semibold text-white">
                      {uploadingKey === 'add-new'
                        ? 'Optimizing image...'
                        : 'Drag & drop a poster image here'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#a996be]">
                      Recommended: wide 16:9 image (e.g., 1280×720)
                    </p>
                    <label className="btn-vice-accent mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Choose Image File</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        data-testid="add-poster-file-input"
                        className="sr-only"
                        onChange={handleAddFileInputChange}
                      />
                    </label>
                  </div>
                )}

                {/* Always keep file input accessible even when preview is open so user can swap file */}
                {stagedImagePath && (
                  <label className="btn-vice-secondary inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Choose a Different Image</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      data-testid="add-poster-file-input"
                      className="sr-only"
                      onChange={handleAddFileInputChange}
                    />
                  </label>
                )}
              </div>

              {/* Right: Caption, Preset Option, Primary Checkbox & Save Button */}
              <div className="lg:col-span-6 space-y-3.5">
                <div>
                  <label
                    htmlFor="new-poster-caption"
                    className="block text-xs font-semibold text-[#d9cce8] mb-1"
                  >
                    Poster Caption (Optional)
                  </label>
                  <input
                    id="new-poster-caption"
                    type="text"
                    placeholder="e.g., Vice City Night Edition"
                    value={stagedCaption}
                    onChange={(e) => setStagedCaption(e.target.value)}
                    className="input-vice w-full rounded-md px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-poster-preset"
                    className="block text-xs font-semibold text-[#d9cce8] mb-1"
                  >
                    Or Pick Built-in Artwork
                  </label>
                  <select
                    id="new-poster-preset"
                    value={
                      POSTER_PRESETS.some((p) => p.value === stagedImagePath)
                        ? stagedImagePath
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) {
                        const preset = POSTER_PRESETS.find((p) => p.value === e.target.value);
                        setStagedImagePath(e.target.value);
                        setStagedFileName(preset?.label || 'Built-in artwork');
                        setStagedMeta('Built-in high-res');
                        setCaptionError('');
                      }
                    }}
                    className="input-vice w-full rounded-md px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="">Choose built-in artwork...</option>
                    {POSTER_PRESETS.map((pr) => (
                      <option key={pr.value} value={pr.value}>
                        {pr.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#e2d6f0] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={makePrimaryOnAdd}
                    onChange={(e) => setMakePrimaryOnAdd(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-pink-500"
                  />
                  <span>
                    <strong className="text-white">Set as Main (#1) poster immediately</strong>
                    <span className="block text-[11px] text-[#a996be]">
                      Shows this poster first on the Customer Website right after saving.
                    </span>
                  </span>
                </label>

                {captionError && (
                  <p className="text-xs font-medium text-rose-300" role="alert">
                    {captionError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={uploadingKey !== null}
                    onClick={handlePublishNewPoster}
                    className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2.5 text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Save &amp; Publish Poster</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-[#10071d] px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#a996be]">
            All saved posters persist automatically across browser refreshes.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="btn-vice-secondary rounded-md px-5 py-2 text-xs font-bold whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>

      {/* Delete Poster Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(posterToDelete)}
        title="Delete This Poster?"
        description={
          posterToDelete
            ? `Remove "${posterToDelete.subtitle || posterToDelete.title}" from ${game.name}?`
            : ''
        }
        detail="The Customer Website carousel will update immediately to show the remaining posters."
        confirmLabel="Yes, Delete Poster"
        cancelLabel="Keep Poster"
        tone="danger"
        onConfirm={handleConfirmDeletePoster}
        onCancel={() => setPosterToDelete(null)}
      />
    </div>
  );
};
