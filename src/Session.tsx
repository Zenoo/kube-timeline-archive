import {
  Camera, ChevronDown, Clock3, Expand,
} from 'lucide-react';
import { useState } from 'react';
import type { Player, SessionMatch } from './archive';
import { archiveDate } from './timeline';
import { Coordinates, PhotoImage } from './Photo';

const photoPageSize = 3;

export const SessionCard = ({
  session,
  player,
  onPlayer,
  onPhoto,
}: {
  session: SessionMatch;
  player: Player;
  onPlayer: () => void;
  onPhoto: (id: number) => void;
}) => {
  const [visible, setVisible] = useState(photoPageSize);
  const time = archiveDate(session.start, 'time');
  const endTime = archiveDate(session.end, 'time');
  const overMidnight = archiveDate(session.start, 'day') !== archiveDate(session.end, 'day');
  const name = player.names[0];

  return (
    <article className="session">
      <div className="session-date">
        <span className="timeline-dot" />
        <time dateTime={new Date(session.start).toISOString()}>
          {archiveDate(session.start, 'short')}
        </time>
        <span className="mono">{time}</span>
      </div>
      <div className="session-card">
        <div className="session-head">
          <div className="session-player">
            <span className={'avatar tone-' + (Number(session.user) % 4)} aria-hidden="true">
              {Array.from(name)[0]?.toUpperCase() || '?'}
            </span>
            <div>
              <h3>
                <button type="button" onClick={onPlayer} title={'Filter by ' + name}>
                  {name}
                </button>
              </h3>
              <span className="session-time">
                <Clock3 size={13} /> {time}
                {session.end !== session.start &&
                  ' – ' +
                    (overMidnight ? archiveDate(session.end, 'short') + ' ' : '') +
                    endTime}
              </span>
            </div>
          </div>
          <span className="photo-count">
            <Camera size={15} />{' '}
            {session.photos.length !== session.total ? session.photos.length + ' of ' : ''}
            {session.total} {session.total === 1 ? 'photo' : 'photos'}
          </span>
        </div>
        <div className="photos">
          {session.photos.slice(0, visible).map((photo) => (
            <button
              type="button"
              className="photo-card"
              key={photo[0]}
              onClick={() => onPhoto(photo[0])}
            >
              <span className="photo-frame">
                <PhotoImage photo={photo} />
                <span className="expand-icon" aria-hidden="true">
                  <Expand size={14} />
                </span>
              </span>
              <span className="photo-caption">
                <strong lang="fr">{photo[2]}</strong>
                <Coordinates photo={photo} />
              </span>
            </button>
          ))}
        </div>
        {visible < session.photos.length && (
          <button
            className="text-button more-photos"
            type="button"
            onClick={() => setVisible(visible + photoPageSize * 2)}
          >
            <ChevronDown size={16} /> Show{' '}
            {Math.min(session.photos.length - visible, photoPageSize * 2)} more{' '}
            {session.photos.length - visible === 1 ? 'photo' : 'photos'}
            {session.photos.length - visible > photoPageSize * 2
              ? ' (' + (session.photos.length - visible) + ' remaining)'
              : ''}
          </button>
        )}
      </div>
    </article>
  );
};
