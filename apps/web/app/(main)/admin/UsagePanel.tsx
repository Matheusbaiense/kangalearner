"use client";

import { useState } from "react";
import { BarChart3, ClipboardList, Globe, TrendingUp } from "lucide-react";
import {
  USAGE_PERIODS,
  funnelSteps,
  mocksPerTaker,
  rate,
  sumBoth,
  type GuestUser,
  type UsageByPeriod,
  type UsagePeriod,
  type UsageReport
} from "@/lib/adminUsage";

const PERIOD_LABEL: Record<UsagePeriod, string> = { 1: "Today", 7: "7 days", 30: "30 days" };

const percent = (value: number | null) => (value === null ? "–" : `${value}%`);
const split = (n: GuestUser) => `${n.guest} guest · ${n.user} signed in`;

function Kpi({ label, value, sub }: { label: string; value: string | number; sub: string }) {
  return (
    <div className="admin-stat-card">
      <div className="admin-stat-body">
        <div className="admin-stat-value">{value}</div>
        <div className="admin-stat-label">{label}</div>
        <div className="admin-stat-sub">{sub}</div>
      </div>
    </div>
  );
}

function BarRow({ label, width, value }: { label: string; width: number; value: string }) {
  return (
    <div className="admin-cat-row admin-usage-row">
      <span>{label}</span>
      <div className="admin-cat-bar-wrap" aria-hidden="true">
        <div className="admin-cat-bar" style={{ width: `${width}%` }} />
      </div>
      <span className="admin-cat-count">{value}</span>
    </div>
  );
}

function Kpis({ r }: { r: UsageReport }) {
  const finished = sumBoth(r.mocksFinished);
  return (
    <div className="admin-kpi-grid">
      <Kpi
        label="Visitors"
        value={r.visitors}
        sub={`${r.returningVisitors} returning (${percent(rate(r.returningVisitors, r.visitors))})`}
      />
      <Kpi label="Signups" value={r.signups} sub="new accounts" />
      <Kpi
        label="People who practised"
        value={sumBoth(r.practised)}
        sub={`${split(r.practised)} · answered 1+ question`}
      />
      <Kpi label="Mocks started" value={sumBoth(r.mocksStarted)} sub={split(r.mocksStarted)} />
      <Kpi label="Mocks finished" value={finished} sub={split(r.mocksFinished)} />
      <Kpi
        label="Pass rate"
        value={percent(rate(sumBoth(r.mocksPassed), finished))}
        sub={`guest ${percent(rate(r.mocksPassed.guest, r.mocksFinished.guest))} · signed in ${percent(
          rate(r.mocksPassed.user, r.mocksFinished.user)
        )}`}
      />
      <Kpi
        label="Mocks per person"
        value={mocksPerTaker(r) ?? "–"}
        sub={`${r.mockTakers} people finished 1+`}
      />
      <Kpi
        label="Active accounts"
        value={r.activeUsers}
        sub={`${r.returningUsers} active on 2+ days (${percent(rate(r.returningUsers, r.activeUsers))})`}
      />
    </div>
  );
}

function StateTable({ rows }: { rows: UsageReport["byState"] }) {
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <caption className="admin-card-title admin-usage-caption">
          <Globe size={15} strokeWidth={2} /> By state
        </caption>
        <thead>
          <tr>
            <th scope="col">State</th>
            <th scope="col">Visitors</th>
            <th scope="col">Practised</th>
            <th scope="col">Mocks finished</th>
            <th scope="col">Pass rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={5}>No activity in this period.</td>
            </tr>
          )}
          {rows.map((row) => (
            <tr key={row.state ?? "none"}>
              <td>{row.state ?? "Not chosen yet"}</td>
              <td>{row.visitors}</td>
              <td>{row.practised}</td>
              <td>{row.finished}</td>
              <td>{percent(rate(row.passed, row.finished))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function UsagePanel({ usage }: { usage: UsageByPeriod | null }) {
  const [period, setPeriod] = useState<UsagePeriod>(7);

  if (!usage) {
    return (
      <div className="admin-card" role="status">
        Usage and conversion numbers are not available yet. They need database migration 038
        (product_events).
      </div>
    );
  }

  const r = usage[period];
  const maxTakers = Math.max(...Object.values(r.mocksPerPerson), 1);

  return (
    <section className="admin-usage" aria-labelledby="admin-usage-title">
      <div className="admin-usage-head">
        <h2 id="admin-usage-title" className="admin-chart-header">
          <TrendingUp size={16} strokeWidth={2} /> Usage and conversion
        </h2>
        <div className="admin-usage-periods" role="group" aria-label="Period">
          {USAGE_PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              className={`admin-tab${p === period ? " active" : ""}`}
              aria-pressed={p === period}
              onClick={() => setPeriod(p)}
            >
              {PERIOD_LABEL[p]}
            </button>
          ))}
        </div>
      </div>
      <p className="admin-users-meta">
        {r.trackingSince
          ? `Visitors, guests, mocks started and the funnel are tracked since ${new Date(r.trackingSince).toLocaleDateString()}. `
          : "No anonymous events yet: visitors, guests, mocks started and the funnel start at zero. "}
        Signups, signed-in practice and signed-in finished mocks include earlier history.
      </p>

      <Kpis r={r} />

      <div className="admin-two-col">
        <div className="admin-card">
          <h3 className="admin-card-title">
            <BarChart3 size={15} strokeWidth={2} /> Funnel (unique browsers)
          </h3>
          <div className="admin-cat-grid">
            {funnelSteps(r.funnel).map((step) => (
              <div key={step.label}>
                <BarRow
                  label={step.label}
                  width={step.ofVisitors ?? 0}
                  value={`${step.count} · ${percent(step.ofVisitors)}`}
                />
                {step.ofPrevious !== null && (
                  <div className="admin-stat-sub">{step.ofPrevious}% of the previous step</div>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="admin-card">
          <h3 className="admin-card-title">
            <ClipboardList size={15} strokeWidth={2} /> Mocks finished per person
          </h3>
          <div className="admin-cat-grid">
            {["1", "2", "3-5", "6+"].map((bucket) => {
              const people = r.mocksPerPerson[bucket] ?? 0;
              return (
                <BarRow
                  key={bucket}
                  label={bucket === "1" ? "1 mock" : `${bucket} mocks`}
                  width={(people / maxTakers) * 100}
                  value={`${people} ${people === 1 ? "person" : "people"}`}
                />
              );
            })}
          </div>
        </div>
      </div>

      <StateTable rows={r.byState} />
    </section>
  );
}
