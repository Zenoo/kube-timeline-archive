import {
  useEffect, useRef, useState,
} from 'react';
import {
  ArrowDownToLine,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Link2,
  MapPin,
  X,
} from 'lucide-react';
import {
  imageBase, type Photo, type Player, type SessionMatch,
} from './archive';
import { archiveDate } from './timeline';

export const imageUrl = (id: number) => imageBase + id + '.webp';

export const PhotoImage = ({
  photo, eager, decorative,
}: {
  photo: Photo;
  eager?: boolean;
  decorative?: boolean;
}) => {
  const [failed, setFailed] = useState(false);
  let alt = '';

  if (!decorative) {
    alt = photo[2] === 'Sans titre' ? 'Untitled Kube screenshot' : photo[2];
  }

  if (photo[5] || failed) {
    return (
      <span className="image-unavailable">
        <ImageOff size={23} aria-hidden="true" />{' '}
        {photo[5] ? 'Image not archived' : 'Image unavailable'}
      </span>
    );
  }

  return (
    <img
      alt={alt}
      src={imageUrl(photo[0])}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
};

export const Coordinates = ({ photo }: { photo: Photo }) => {
  return photo[3] !== null && photo[4] !== null ? (
    <span className="coords">
      <MapPin size={13} aria-hidden="true" /> {'[' + photo[3] + '] [' + photo[4] + ']'}
    </span>
  ) : (
    <span className="coords">Location unknown</span>
  );
};

export const PhotoDialog = ({
  session,
  player,
  photoId,
  onNavigate,
  onClose,
}: {
  session: SessionMatch;
  player: Player;
  photoId: number;
  onNavigate: (id: number) => void;
  onClose: () => void;
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [shared, setShared] = useState(false);
  const position = session.photos.findIndex(([id]) => id === photoId);
  const photo = session.photos[position];

  useEffect(() => {
    const element = dialog.current;

    if (!element) {
      return;
    }

    const previousFocus = document.activeElement;

    element.showModal();
    closeButton.current?.focus();

    return () => {
      element.close();

      if (previousFocus instanceof HTMLElement) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  const goTo = (index: number) => {
    const target = session.photos[index];

    if (target) {
      setShared(false);
      onNavigate(target[0]);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="photo-dialog"
      aria-labelledby="viewer-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          goTo(position + (event.key === 'ArrowLeft' ? -1 : 1));
        }
      }}
    >
      <div className="viewer">
        <div className="viewer-top">
          <span className="mono">
            PHOTO {position + 1} / {session.photos.length}
          </span>
          <button
            ref={closeButton}
            className="icon-button"
            aria-label="Close photo"
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </div>
        <div className="viewer-stage">
          <button
            className="icon-button viewer-prev"
            aria-label="Previous photo"
            onClick={() => goTo(position - 1)}
            disabled={position === 0}
          >
            <ChevronLeft />
          </button>
          <div className="viewer-image">
            <PhotoImage key={photo[0]} photo={photo} eager />
          </div>
          <button
            className="icon-button viewer-next"
            aria-label="Next photo"
            onClick={() => goTo(position + 1)}
            disabled={position + 1 >= session.photos.length}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="viewer-caption">
          <div>
            <h2 id="viewer-title" lang="fr">
              {photo[2]}
            </h2>
            <p>
              By {player.names[0]} · {archiveDate(photo[1], 'day')} at{' '}
              {archiveDate(photo[1], 'time')}
            </p>
            <div className="viewer-meta">
              <Coordinates photo={photo} />
              <span>#{photo[0]}</span>
            </div>
          </div>
          <div className="viewer-actions">
            <button
              type="button"
              className="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.href);
                  setShared(true);
                } catch {
                  window.prompt('Copy the link to this photo', location.href);
                }
              }}
            >
              <Link2 size={16} /> {shared ? 'Link copied' : 'Copy link'}
            </button>
            {!photo[5] && (
              <a className="button" href={imageUrl(photo[0])} target="_blank" rel="noreferrer">
                <ArrowDownToLine size={16} /> Original image
              </a>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
};
