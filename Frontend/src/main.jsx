import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/montserrat';
import '@fontsource-variable/syne';
import { api, eventImage } from './api';
import './styles.css';

const views = { events: 'Campus Events', organizer: 'Organizer Studio', reports: 'Admin Reports' };
const filters = ['All', 'Open', 'Full'];

function useRequest(load, dependencies, enabled = true) {
  const [result, setResult] = useState({});
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ dependencies, data });
      },
      (error) => {
        if (!controller.signal.aborted) setResult({ dependencies, error: error.message });
      },
    );
    return () => controller.abort();
  }, [enabled, ...dependencies]);

  if (!enabled) return {};
  if (dependencies.some((value, index) => !Object.is(value, result.dependencies?.[index])) ||
      !result.dependencies) return { loading: true };
  return result;
}

function useRosters(events, revision, enabled) {
  return useRequest(async (signal) => {
    const counts = {};
    for (let start = 0; start < events.length; start += 6) {
      signal.throwIfAborted();
      await Promise.all(events.slice(start, start + 6).map(async ({ id }) => {
        try {
          counts[id] = (await api.attendees(id, signal)).length;
        } catch {
          counts[id] = null;
        }
      }));
    }
    return counts;
  }, [events, revision], enabled);
}

function eventStatus(event, count) {
  const status = event.status?.toLowerCase();
  if (status && !['open', 'full', 'upcoming'].includes(status)) return status;
  if (count != null && event.capacity != null && count >= Number(event.capacity)) return 'Full';
  if (status === 'full') return 'Full';
  return status === 'upcoming' ? 'Upcoming' : 'Open';
}

const isOpen = (status) => status === 'Open' || status === 'Upcoming';

function dateLabel(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
}

function Badge({ status }) {
  return <span className={`badge ${isOpen(status) ? 'open' : ''}`}>{status}</span>;
}

function EventArt({ event, compact = false }) {
  const source = eventImage(event);
  const [failedImage, setFailedImage] = useState();
  const theme = [...String(event.title || event.id)]
    .reduce((total, char) => total + char.charCodeAt(0), 0) % 3;
  return <div className={`event-art art-${theme} ${compact ? 'compact-art' : ''}`} aria-hidden="true">
    {source && failedImage !== source && <img src={source} alt="" onError={() => setFailedImage(source)} />}
  </div>;
}

function Metrics({ metrics }) {
  return <div className="metrics">
    {metrics.map(([label, value]) => <div className="panel metric" key={label}>
      <span>{label}</span><strong>{value}</strong>
    </div>)}
  </div>;
}

function Sidebar({ view, userId, onLookup, registrations, events, counts }) {
  if (view === 'reports') return <aside className="stack">
    <section className="panel padded">
      <h2>Database Records</h2>
      <dl className="facts">
        <div><dt>Events</dt><dd>{events?.length ?? '—'}</dd></div>
        <div><dt>Events with registration counts</dt><dd>{counts ? Object.values(counts).filter(Number.isFinite).length : '—'}</dd></div>
      </dl>
    </section>
  </aside>;

  const open = events?.filter((event) => isOpen(eventStatus(event, counts?.[event.id]))).length;
  return <aside className="stack sidebar">
    <section className="panel padded">
      <form className="stack tight" onSubmit={(event) => {
        event.preventDefault();
        onLookup(new FormData(event.currentTarget).get('userId').trim());
      }}>
        <label htmlFor="user-id">Registration user ID</label>
        <input id="user-id" name="userId" placeholder="Enter your user ID" />
        <button type="submit">Find registrations</button>
      </form>
    </section>
    <Metrics metrics={[[ 'Open Events', open ?? '—' ], [ 'My Passes', registrations.data?.length ?? '—' ]]} />
    <section className="panel padded">
      <h2 className="section-title">My Registrations</h2>
      {!userId && <p className="muted">Enter your existing user ID to see your passes.</p>}
      {registrations.loading && <p role="status">Loading registrations…</p>}
      {registrations.error && <p className="error" role="alert">{registrations.error}</p>}
      {registrations.data?.length === 0 && <p className="muted">No registrations found.</p>}
      {registrations.data?.length > 0 && <ul className="record-list">
        {registrations.data.map((row) => <li key={row.id}>
          <strong>{events?.find((event) => event.id === row.event_id)?.title || row.event_id}</strong>
          <small>{dateLabel(row.created_at)}</small>
        </li>)}
      </ul>}
    </section>
  </aside>;
}

function EventFeed({ events, counts, selected, onSelect }) {
  return events.map((event) => {
    const count = counts?.[event.id];
    return <button className="panel event-card" key={event.id} onClick={() => onSelect(event.id)}
      aria-pressed={selected === event.id}>
      <EventArt event={event} compact />
      <div className="event-card-copy">
        <Badge status={eventStatus(event, count)} />
        <h2>{event.title}</h2>
        <p>{event.description}</p>
        <small>{count == null ? 'Registration count unavailable' : `${count} registered`}
          {event.capacity != null && ` · ${event.capacity} seats`}</small>
      </div>
    </button>;
  });
}

function EventInspector({ event, detail, roster, organizer, userId, registrations, onRegistered, counts }) {
  const [submission, setSubmission] = useState({});
  const current = detail.data || event;
  const count = roster.data?.length ?? counts?.[event.id];
  const status = eventStatus(current, count);
  const registered = registrations.data?.some((row) => row.event_id === event.id);
  const message = submission.userId === userId ? submission : {};

  async function register() {
    if (!userId || submission.pending || registered || !isOpen(status)) return;
    setSubmission({ userId, pending: true });
    try {
      await api.register(userId, event.id);
      setSubmission({ userId, success: 'Registration confirmed.' });
      onRegistered();
    } catch (error) {
      setSubmission({ userId, error: error.message });
    }
  }

  return <aside id="event-details" tabIndex={-1} className="panel inspector" aria-label="Event details">
    <EventArt event={current} />
    <div className="padded stack">
      <div className="split"><span className="eyebrow">Event Details</span><Badge status={status} /></div>
      <div>
        <h2>{current.title}</h2>
        <p className="muted">{current.description}</p>
      </div>
      {detail.error && <p className="error" role="alert">{detail.error}</p>}
      <dl className="facts">
        {current.organizer_id && <div><dt>Organizer</dt><dd><code>{current.organizer_id}</code></dd></div>}
        <div><dt>Capacity</dt><dd>{current.capacity ?? '—'}</dd></div>
        <div><dt>Registered</dt><dd>{count ?? '—'}</dd></div>
      </dl>
      {current.capacity > 0 && count != null &&
        <progress max={current.capacity} value={Math.min(count, current.capacity)} aria-label="Capacity used" />}
      {organizer ? <section>
        <h3 className="section-title">Attendee Roster</h3>
        {roster.loading && <p role="status">Loading attendees…</p>}
        {roster.error && <p className="error" role="alert">{roster.error}</p>}
        {roster.data?.length === 0 && <p className="muted">No attendees registered.</p>}
        {roster.data?.length > 0 && <ul className="record-list">
          {roster.data.map((row, index) => <li key={row.id}>
            <strong>Attendee {index + 1}</strong>
            <small>{dateLabel(row.created_at)}</small>
          </li>)}
        </ul>}
      </section> : <div className="stack tight">
        <button className="primary" onClick={register}
          disabled={!userId || submission.pending || registrations.loading || registered || message.success || !isOpen(status)}>
          {registered || message.success ? 'Registered' : submission.pending ? 'Registering…' : 'Register for Event'}
        </button>
        {!userId && <small className="muted">Enter your registration user ID to register.</small>}
        {userId && <small className="muted">Registration user ID <code>{userId}</code></small>}
        {message.error && <p className="error" role="alert">{message.error}</p>}
        {message.success && <p role="status">{message.success}</p>}
      </div>}
    </div>
  </aside>;
}

function Reports({ events, counts, loading }) {
  const complete = counts && events.every((event) => counts[event.id] != null);
  const total = complete ? events.reduce((sum, event) => sum + counts[event.id], 0) : '—';
  const capacityEvents = events.filter(({ capacity }) => capacity > 0);
  const fill = complete && capacityEvents.length
    ? Math.round(capacityEvents.reduce((sum, event) => sum + counts[event.id] / event.capacity, 0) /
      capacityEvents.length * 100) + '%'
    : '—';

  return <>
    <Metrics metrics={[[ 'Total Events', events.length ], [ 'Total Registrations', total ], [ 'Avg. Fill Rate', fill ]]} />
    {loading && <p role="status">Loading registration counts…</p>}
    {counts && !complete && <p className="muted">Some registration counts could not be loaded.</p>}
    <section className="panel table-panel">
      <h2 className="padded">Event Capacity &amp; Registration Report</h2>
      <div className="table-scroll">
        <table>
          <thead><tr>{['Event', 'Organizer', 'Registered', 'Capacity', 'Fill rate', 'Status'].map((heading) =>
            <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
          <tbody>{events.map((event) => {
            const count = counts?.[event.id];
            return <tr key={event.id}>
              <th scope="row">{event.title}</th>
              <td><code>{event.organizer_id ?? '—'}</code></td>
              <td>{count ?? '—'}</td>
              <td>{event.capacity ?? '—'}</td>
              <td>{event.capacity > 0 && count != null ? `${Math.round(count / event.capacity * 100)}%` : '—'}</td>
              <td><Badge status={eventStatus(event, count)} /></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  </>;
}

function currentView() {
  const hash = window.location.hash.slice(1);
  return Object.hasOwn(views, hash) ? hash : 'events';
}

function App() {
  const [view, setView] = useState(currentView);
  const [userId, setUserId] = useState('');
  const [filter, setFilter] = useState('All');
  const [selectedId, setSelectedId] = useState();
  const [revision, setRevision] = useState(0);
  const [eventsRevision, setEventsRevision] = useState(0);
  const [lookupRevision, setLookupRevision] = useState(0);

  useEffect(() => {
    const updateView = () => {
      setView(currentView());
      setFilter('All');
    };
    window.addEventListener('hashchange', updateView);
    return () => window.removeEventListener('hashchange', updateView);
  }, []);

  const reports = view === 'reports';
  const events = useRequest(api.events, [eventsRevision]);
  const counts = useRosters(events.data, revision, Boolean(events.data?.length));
  const visibleEvents = events.data?.filter((event) => {
    const status = eventStatus(event, counts.data?.[event.id]);
    return filter === 'All' || (filter === 'Open' ? isOpen(status) : status === filter);
  });
  const selected = visibleEvents?.find(({ id }) => id === selectedId) || visibleEvents?.[0];
  const detail = useRequest((signal) => api.event(selected.id, signal), [selected?.id, revision], !reports && !!selected);
  const roster = useRequest((signal) => api.attendees(selected.id, signal), [selected?.id, revision], view === 'organizer' && !!selected);
  const registrations = useRequest((signal) => api.registrations(userId, signal),
    [userId, revision, lookupRevision], Boolean(userId));
  const refresh = () => setRevision((value) => value + 1);

  return <>
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="#events">
          <span className="brand-icon" aria-hidden="true"><span /></span>
          <span><strong>QuadConnect</strong><small>Campus Event Hub</small></span>
        </a>
        <nav aria-label="Campus workspace">
          {Object.entries(views).map(([key, title]) => <a key={key} href={`#${key}`}
            aria-current={key === view ? 'page' : undefined}>{title}</a>)}
        </nav>
      </div>
    </header>
    <main className={`workspace ${reports ? 'report-workspace' : ''}`}>
      <Sidebar view={view} userId={userId} onLookup={(id) => {
        setUserId(id);
        setLookupRevision((value) => value + 1);
      }} registrations={registrations} events={events.data} counts={counts.data} />
      <section className="stack content" aria-labelledby="view-title">
        <header className="split page-heading">
          <div>
            <h1 id="view-title">{reports ? 'Campus Event Reports' : view === 'organizer' ? 'Organizer Events' : 'Campus Events'}</h1>
            <p className="muted">{reports ? 'Review registrations and event capacity.' :
              view === 'organizer' ? 'Select an event to view its attendee roster.' : 'Browse campus events and reserve a spot.'}</p>
          </div>
          {!reports && <div className="filters" aria-label="Event status">
            {filters.map((name) => <button key={name} aria-pressed={name === filter} onClick={() => setFilter(name)}>{name}</button>)}
          </div>}
        </header>
        {events.loading && <p className="panel padded" role="status">Loading campus events…</p>}
        {events.error && <div className="panel padded stack">
          <p className="error" role="alert">Unable to load events. {events.error}</p>
          <button onClick={() => setEventsRevision((value) => value + 1)}>Try again</button>
        </div>}
        {events.data?.length === 0 && <p className="panel padded">No campus events are available.</p>}
        {reports && !!events.data?.length && <Reports events={events.data} counts={counts.data} loading={counts.loading} />}
        {!reports && !!events.data?.length && (visibleEvents.length
          ? <EventFeed events={visibleEvents} counts={counts.data} selected={selected?.id} onSelect={(id) => {
            setSelectedId(id);
            if (window.matchMedia('(max-width: 720px)').matches) {
              requestAnimationFrame(() => document.getElementById('event-details')?.focus());
            }
          }} />
          : <p className="panel padded">No events match this filter.</p>)}
      </section>
      {!reports && selected && <EventInspector key={selected.id} event={selected} detail={detail} roster={roster}
        organizer={view === 'organizer'} userId={userId} registrations={registrations}
        onRegistered={refresh} counts={counts.data} />}
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
