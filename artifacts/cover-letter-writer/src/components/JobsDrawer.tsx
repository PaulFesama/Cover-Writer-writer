import { useEffect, useId, useState } from 'react';
import { Briefcase, Building2, CalendarDays, ChevronDown, ChevronUp, Lock, MapPin, RefreshCw, Wand2, WifiOff } from 'lucide-react';
import { Modal } from './Modal';
import { configured, listVacancies, recordEvent, type Vacancy } from '@/lib/backend';

interface Props {
  open: boolean;
  onClose: () => void;
  pro: boolean;
  onApply: (vacancy: Vacancy) => void | boolean | Promise<boolean>;
  onUnlock: () => void;
}

interface VacancyCardProps {
  vacancy: Vacancy;
  applied: boolean;
  onApply: () => void;
}

function VacancyCard({ vacancy, applied, onApply }: VacancyCardProps) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = `job-details-${useId()}`;
  const description = vacancy.description?.trim();
  const normalizedDescription = description?.replace(/\s+/g, ' ');
  const previewEnd = normalizedDescription?.lastIndexOf(' ', 140) ?? -1;
  const descriptionPreview = normalizedDescription && normalizedDescription.length > 140
    ? `${normalizedDescription.slice(0, previewEnd > 0 ? previewEnd : 140).trimEnd()}…`
    : normalizedDescription;

  return (
    <article className="card job" data-testid={`card-job-${vacancy.id}`}>
      <div className="job-heading">
        <h3>{vacancy.title}</h3>
        {!vacancy.show_on_free && <span className="pro-pill">Pro</span>}
      </div>
      <div className="job-meta-list">
        {vacancy.company && (
          <span className="job-meta-pill company">
            <Building2 size={14} aria-hidden="true" />
            {vacancy.company}
          </span>
        )}
        {vacancy.location && (
          <span className="job-meta-pill location">
            <MapPin size={14} aria-hidden="true" />
            {vacancy.location}
          </span>
        )}
      </div>
      <p className="job-description-preview">
        {descriptionPreview || 'No description provided.'}
      </p>
      <button
        type="button"
        className="job-details-toggle"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded((value) => !value)}
        data-testid={`button-job-details-${vacancy.id}`}
      >
        <span>{expanded ? 'Show less' : 'View full details'}</span>
        {expanded ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
      </button>
      <div
        id={detailsId}
        className={`job-details${expanded ? ' open' : ''}`}
        aria-hidden={!expanded}
      >
        <div className="job-details-inner">
          <div className="job-full-description">
            {description
              ? <p className="description">{description}</p>
              : <p className="job-no-description">No additional description is available.</p>}
          </div>
          <div className="acts">
            <button
              className="btn btn-primary btn-sm"
              onClick={onApply}
              disabled={!expanded}
              data-testid={`button-autofill-${vacancy.id}`}
            >
              <Wand2 size={16} />
              {applied ? 'Added to letter' : 'Use in letter'}
            </button>
          </div>
          {vacancy.due_date && (
            <div className="job-card-footer">
              <span className="job-deadline">
                <CalendarDays size={15} aria-hidden="true" />
                <span>Apply before {new Date(vacancy.due_date).toLocaleDateString()}</span>
              </span>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function JobsDrawer({ open, onClose, pro, onApply, onUnlock }: Props) {
  const [vacancies, setVacancies] = useState<Vacancy[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [applied, setApplied] = useState<string | null>(null);
  const [locationFilter, setLocationFilter] = useState('');

  async function load() {
    if (!configured) return;
    setLoading(true);
    setError(null);
    try { setVacancies(await listVacancies()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load vacancies.'); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    if (open) { setApplied(null); setLocationFilter(''); void load(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pro]);

  function track(id: string) { recordEvent('job_click', id).catch(() => undefined); }
  async function apply(vacancy: Vacancy) {
    const result = await onApply(vacancy);
    track(vacancy.id);
    if (result !== false) setApplied(vacancy.id);
  }
  const publicJobs = (vacancies ?? []).filter((job) => job.show_on_free && !job.locked);
  const teasers = pro ? [] : (vacancies ?? []).filter((job) => !job.show_on_free || job.locked).slice(0, 4);
  const authorizedJobs = pro ? (vacancies ?? []) : publicJobs;
  const normalizedLocationFilter = locationFilter.trim().toLocaleLowerCase();
  const matchingJobs = normalizedLocationFilter
    ? authorizedJobs.filter((job) => job.location?.toLocaleLowerCase().includes(normalizedLocationFilter))
    : authorizedJobs;
  // Teaser cards are deliberately independent of the location filter: their
  // hidden location must not affect whether they appear.
  const visibleJobs = [...matchingJobs, ...teasers];

  return (
    <Modal open={open} onClose={onClose} variant="drawer" title="Current vacancies" description="Choose a role to place its details into your letter. Everything remains in this tab's memory.">
      {!configured ? (
        <div className="empty" data-testid="status-jobs-disconnected"><div className="ring"><WifiOff size={22} /></div><h3>Vacancies are unavailable</h3>The listings service is not connected. You can keep writing without it.</div>
      ) : loading && !vacancies ? (
        [0, 1, 2].map((i) => <div className="card" key={i}><div className="skel" style={{ height: 16, width: '60%' }} /><div className="skel" style={{ height: 12, width: '40%', marginTop: 10 }} /></div>)
      ) : error ? (
        <div className="empty" role="alert"><div className="ring"><WifiOff size={22} /></div><h3>Could not load vacancies</h3><p style={{ marginBottom: 14 }}>{error}</p><button className="btn" onClick={load} data-testid="button-jobs-retry"><RefreshCw size={16} />Retry</button></div>
      ) : authorizedJobs.length === 0 && teasers.length === 0 ? (
        <div className="empty" data-testid="status-jobs-empty"><div className="ring"><Briefcase size={22} /></div><h3>No open vacancies right now</h3>New roles are posted from time to time. Your letter works with any application in the meantime.</div>
      ) : (
        <>
          {!pro && teasers.length > 0 && <p className="small">Free listings are shown first. Pro previews reveal title only; no company or role details are exposed.</p>}
          {authorizedJobs.length > 0 && (
            <div className="field">
              <label htmlFor="jobs-location-filter">Search by location</label>
              <input
                id="jobs-location-filter"
                className="input"
                type="search"
                value={locationFilter}
                onChange={(event) => setLocationFilter(event.target.value)}
                placeholder="City, region, or remote"
                aria-controls="jobs-results"
              />
            </div>
          )}
          {normalizedLocationFilter && matchingJobs.length === 0 && (
            <p className="small" role="status">No vacancies match “{locationFilter.trim()}”.</p>
          )}
          <div id="jobs-results">
            {visibleJobs.map((vacancy) => {
              const locked = !pro && (!vacancy.show_on_free || vacancy.locked);
              if (locked) return (
                <article className="card job job-locked" key={vacancy.id} data-testid={`card-job-locked-${vacancy.id}`}>
                  <div className="job-heading">
                    <h3>{vacancy.title}</h3>
                    <span className="badge pro"><Lock size={12} /> Pro</span>
                  </div>
                  <p className="job-locked-note">Company, location, description and closing date are hidden.</p>
                  <div className="acts"><button className="btn btn-primary btn-sm" onClick={onUnlock} data-testid={`button-unlock-job-${vacancy.id}`}>See Pro access</button></div>
                </article>
              );
              return (
                <VacancyCard
                  key={vacancy.id}
                  vacancy={vacancy}
                  applied={applied === vacancy.id}
                  onApply={() => void apply(vacancy)}
                />
              );
            })}
          </div>
        </>
      )}
      {loading && vacancies && <p className="small" role="status">Refreshing vacancies…</p>}
    </Modal>
  );
}
