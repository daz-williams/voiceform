import { useEffect, useState } from 'react';
import { api, type AnalyticsData } from '../api.js';
import * as ui from '../ui.js';

/** Starts, submissions, completion rate, and a 14-day activity bar chart. */
export function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getAnalytics().then(setData).catch((e) => setError((e as Error).message));
  }, []);

  if (error) return <div className={ui.page}><p className={ui.errorText}>{error}</p></div>;
  if (!data) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  // Last 14 days of submissions, all forms combined.
  const days: string[] = [];
  for (let i = 13; i >= 0; i--) {
    days.push(new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10));
  }
  const submitsByDay = Object.fromEntries(days.map((d) => [d, 0]));
  for (const row of data.daily) {
    if (row.kind === 'submit' && row.day in submitsByDay) submitsByDay[row.day] += row.n;
  }
  const max = Math.max(1, ...Object.values(submitsByDay));

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <h1 className={ui.pageTitle}>Analytics</h1>
      </header>
      <p className={ui.cx(ui.muted, ui.marketplaceBlurb)}>
        A "start" is counted when a visitor begins the conversation; completion rate is
        submissions ÷ starts. Counting began when you upgraded to this version.
      </p>

      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Submissions — last 14 days</h3>
        <div className="flex h-[120px] items-end gap-1">
          {days.map((d) => (
            <div key={d} className="group flex flex-1 flex-col items-center gap-1" title={`${d}: ${submitsByDay[d]}`}>
              <span className="text-[10px] text-muted opacity-0 group-hover:opacity-100">{submitsByDay[d]}</span>
              <div
                className="w-full rounded-t bg-accent/80"
                style={{ height: `${Math.round((submitsByDay[d] / max) * 90)}px`, minHeight: submitsByDay[d] ? 3 : 1 }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-muted">
          <span>{days[0].slice(5)}</span>
          <span>{days[days.length - 1].slice(5)}</span>
        </div>
      </div>

      <div className={ui.cx(ui.tableWrap, 'mt-4')}>
        <table className={ui.table}>
          <thead>
            <tr>
              <th className={ui.th}>Form</th>
              <th className={ui.th}>Starts</th>
              <th className={ui.th}>Submissions</th>
              <th className={ui.th}>Completion</th>
              <th className={ui.th}>All-time</th>
            </tr>
          </thead>
          <tbody>
            {data.forms.map((f) => (
              <tr key={f.id}>
                <td className={ui.td}>{f.name}{f.archived ? ' (archived)' : ''}</td>
                <td className={ui.td}>{f.starts}</td>
                <td className={ui.td}>{f.submissions}</td>
                <td className={ui.td}>
                  {f.completionRate === null ? <span className={ui.muted}>—</span> : `${Math.round(f.completionRate * 100)}%`}
                </td>
                <td className={ui.td}>{f.allTimeSubmissions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
