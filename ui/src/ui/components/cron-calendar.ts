// Cron Calendar View Component
// Timeline and calendar visualization for cron jobs

import { html, nothing } from "lit";
import { ifDefined } from "lit/directives/if-defined.js";
import type { CronJob } from "../types.ts";

export type CronCalendarProps = {
  jobs: CronJob[];
  viewMode: "timeline" | "day" | "week";
  selectedDate: string; // ISO date string
  onJobClick: (job: CronJob) => void;
  onViewModeChange: (mode: "timeline" | "day" | "week") => void;
  onDateChange: (date: string) => void;
};

// Parse cron expression to get next run times
function parseCronToMinutes(cronExpr: string): number[] {
  // Simple parser for common patterns: "0 HH * * *" (daily at HH:00)
  const match = cronExpr.match(/^(\d+)\s+(\d+)\s+\*\s+\*\s+\*$/);
  if (match) {
    const hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    return [hours * 60 + minutes];
  }
  // For "30 8 * * *" = 8:30
  return [];
}

// Get jobs grouped by hour for a specific date
export function getJobsByHour(jobs: CronJob[], date: Date): Map<number, CronJob[]> {
  const result = new Map<number, CronJob[]>();
  
  for (let hour = 0; hour < 24; hour++) {
    result.set(hour, []);
  }
  
  for (const job of jobs) {
    if (!job.enabled || !job.schedule?.expr) continue;
    
    const minutes = parseCronToMinutes(job.schedule.expr);
    if (minutes.length > 0) {
      const hour = Math.floor(minutes[0] / 60);
      const existing = result.get(hour) || [];
      existing.push(job);
      result.set(hour, existing);
    }
  }
  
  return result;
}

// Get jobs for week view (Mon-Sun columns)
export function getJobsByDayOfWeek(jobs: CronJob[]): Map<number, CronJob[]> {
  const result = new Map<number, CronJob[]>();
  
  for (let day = 0; day < 7; day++) {
    result.set(day, []);
  }
  
  // For simplicity, assume all daily cron jobs run on all days
  for (const job of jobs) {
    if (!job.enabled || !job.schedule?.expr) continue;
    
    // Add to all days for daily jobs
    for (let day = 0; day < 7; day++) {
      const existing = result.get(day) || [];
      existing.push(job);
      result.set(day, existing);
    }
  }
  
  return result;
}

function getStatusColor(job: CronJob): string {
  const status = job.state?.lastStatus;
  if (status === "ok") return "#22c55e";
  if (status === "error") return "#ef4444";
  if (status === "skipped") return "#f59e0b";
  return "#6b7280";
}

function formatTime(hour: number, minute: number = 0): string {
  return `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
}

// Render Timeline View (horizontal 00:00-23:59)
export function renderTimelineView(props: CronCalendarProps) {
  const { jobs } = props;
  
  // Group jobs by time
  const timeSlots = new Map<string, CronJob[]>();
  for (const job of jobs) {
    if (!job.enabled || !job.schedule?.expr) continue;
    
    const minutes = parseCronToMinutes(job.schedule.expr);
    for (const min of minutes) {
      const hour = Math.floor(min / 60);
      const minInHour = min % 60;
      const key = `${hour}:${minInHour}`;
      const existing = timeSlots.get(key) || [];
      existing.push(job);
      timeSlots.set(key, existing);
    }
  }
  
  return html`
    <div class="cron-calendar-timeline">
      <div class="cron-timeline-header">
        ${Array.from({ length: 24 }, (_, i) => html`
          <div class="cron-timeline-hour-label">${formatTime(i)}</div>
        `)}
      </div>
      <div class="cron-timeline-track">
        ${Array.from(timeSlots.entries()).map(([time, slotJobs]) => {
          const [hour, min] = time.split(":").map(Number);
          const position = ((hour * 60 + min) / (24 * 60)) * 100;
          return html`
            <div 
              class="cron-timeline-marker" 
              style="left: ${position}%"
              @click=${() => slotJobs[0] && props.onJobClick(slotJobs[0])}
            >
              <div class="cron-timeline-dot" style="background: ${getStatusColor(slotJobs[0])}"></div>
              <div class="cron-timeline-tooltip">
                <strong>${time}</strong>
                ${slotJobs.map(job => html`<div>${job.name}</div>`)}
              </div>
            </div>
          `;
        })}
      </div>
    </div>
  `;
}

// Render Day View (vertical calendar)
export function renderDayView(props: CronCalendarProps) {
  const { jobs } = props;
  const jobsByHour = getJobsByHour(jobs, new Date(props.selectedDate));
  
  return html`
    <div class="cron-calendar-day">
      ${Array.from({ length: 24 }, (_, hour) => {
        const hourJobs = jobsByHour.get(hour) || [];
        if (hourJobs.length === 0) return nothing;
        
        return html`
          <div class="cron-day-hour-row">
            <div class="cron-day-hour-label">${formatTime(hour)}</div>
            <div class="cron-day-hour-jobs">
              ${hourJobs.map(job => html`
                <div 
                  class="cron-day-job-card"
                  style="border-left-color: ${getStatusColor(job)}"
                  @click=${() => props.onJobClick(job)}
                >
                  <div class="cron-day-job-name">${job.name}</div>
                  <div class="cron-day-job-agent">${job.agentId}</div>
                </div>
              `)}
            </div>
          </div>
        `;
      })}
    </div>
  `;
}

// Render Week View (7 columns)
export function renderWeekView(props: CronCalendarProps) {
  const { jobs } = props;
  const jobsByDay = getJobsByDayOfWeek(jobs);
  const days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  
  return html`
    <div class="cron-calendar-week">
      <div class="cron-week-header">
        ${days.map(day => html`<div class="cron-week-day-header">${day}</div>`)}
      </div>
      <div class="cron-week-body">
        ${Array.from({ length: 7 }, (_, dayIndex) => {
          const dayJobs = jobsByDay.get(dayIndex) || [];
          return html`
            <div class="cron-week-day-column">
              ${dayJobs.map(job => html`
                <div 
                  class="cron-week-job-card"
                  style="border-left-color: ${getStatusColor(job)}"
                  @click=${() => props.onJobClick(job)}
                >
                  <div class="cron-week-job-time">${job.schedule?.expr?.split(" ")[1] || ""}</div>
                  <div class="cron-week-job-name">${job.name}</div>
                </div>
              `)}
            </div>
          `;
        })}
      </div>
    </div>
  `;
}

// Main Calendar Component
export function renderCronCalendar(props: CronCalendarProps) {
  const enabledCount = props.jobs.filter(j => j.enabled).length;
  const okCount = props.jobs.filter(j => j.state?.lastStatus === "ok").length;
  const errorCount = props.jobs.filter(j => j.state?.lastStatus === "error").length;
  
  // Find next job
  const now = Date.now();
  const nextJob = props.jobs
    .filter(j => j.enabled && j.state?.nextRunAtMs && j.state.nextRunAtMs > now)
    .sort((a, b) => (a.state?.nextRunAtMs || 0) - (b.state?.nextRunAtMs || 0))[0];
  
  const nextRunMs = nextJob?.state?.nextRunAtMs;
  const nextRunRel = nextRunMs 
    ? Math.round((nextRunMs - now) / 60000) 
    : null;
  
  return html`
    <section class="card cron-calendar">
      <div class="cron-calendar-header">
        <div class="cron-calendar-title">📅 Calendar View</div>
        <div class="cron-calendar-controls">
          <div class="cron-calendar-views">
            <button 
              class="cron-view-btn ${props.viewMode === 'timeline' ? 'active' : ''}"
              @click=${() => props.onViewModeChange("timeline")}
            >Timeline</button>
            <button 
              class="cron-view-btn ${props.viewMode === 'day' ? 'active' : ''}"
              @click=${() => props.onViewModeChange("day")}
            >Day</button>
            <button 
              class="cron-view-btn ${props.viewMode === 'week' ? 'active' : ''}"
              @click=${() => props.onViewModeChange("week")}
            >Week</button>
          </div>
        </div>
      </div>
      
      <div class="cron-calendar-stats">
        <div class="cron-stat">
          <span class="cron-stat-value">${enabledCount}</span>
          <span class="cron-stat-label">Active</span>
        </div>
        <div class="cron-stat cron-stat-ok">
          <span class="cron-stat-value">${okCount}</span>
          <span class="cron-stat-label">OK</span>
        </div>
        <div class="cron-stat cron-stat-error">
          <span class="cron-stat-value">${errorCount}</span>
          <span class="cron-stat-label">Errors</span>
        </div>
        ${nextRunRel !== null ? html`
          <div class="cron-stat cron-stat-next">
            <span class="cron-stat-value">${nextRunRel}m</span>
            <span class="cron-stat-label">Next: ${nextJob?.name}</span>
          </div>
        ` : nothing}
      </div>
      
      <div class="cron-calendar-content">
        ${props.viewMode === "timeline" ? renderTimelineView(props) : nothing}
        ${props.viewMode === "day" ? renderDayView(props) : nothing}
        ${props.viewMode === "week" ? renderWeekView(props) : nothing}
      </div>
    </section>
  `;
}

// CSS styles (to be added to the main stylesheet)
export const CRON_CALENDAR_CSS = `
  .cron-calendar {
    margin-bottom: 16px;
  }
  
  .cron-calendar-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
  }
  
  .cron-calendar-title {
    font-size: 18px;
    font-weight: 600;
  }
  
  .cron-calendar-views {
    display: flex;
    gap: 4px;
  }
  
  .cron-view-btn {
    padding: 6px 12px;
    border: 1px solid #e5e7eb;
    background: #fff;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
  }
  
  .cron-view-btn.active {
    background: #3b82f6;
    color: #fff;
    border-color: #3b82f6;
  }
  
  .cron-calendar-stats {
    display: flex;
    gap: 16px;
    padding: 12px;
    background: #f9fafb;
    border-radius: 8px;
    margin-bottom: 16px;
  }
  
  .cron-stat {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  
  .cron-stat-value {
    font-size: 24px;
    font-weight: 700;
  }
  
  .cron-stat-label {
    font-size: 12px;
    color: #6b7280;
  }
  
  .cron-stat-ok .cron-stat-value { color: #22c55e; }
  .cron-stat-error .cron-stat-value { color: #ef4444; }
  .cron-stat-next .cron-stat-value { color: #3b82f6; }
  
  /* Timeline View */
  .cron-calendar-timeline {
    position: relative;
  }
  
  .cron-timeline-header {
    display: flex;
    border-bottom: 1px solid #e5e7eb;
    padding-bottom: 8px;
    margin-bottom: 16px;
  }
  
  .cron-timeline-hour-label {
    flex: 1;
    text-align: center;
    font-size: 11px;
    color: #6b7280;
  }
  
  .cron-timeline-track {
    position: relative;
    height: 40px;
    background: #f9fafb;
    border-radius: 4px;
  }
  
  .cron-timeline-marker {
    position: absolute;
    transform: translateX(-50%);
    cursor: pointer;
  }
  
  .cron-timeline-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid #fff;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }
  
  .cron-timeline-tooltip {
    display: none;
    position: absolute;
    top: -30px;
    left: 50%;
    transform: translateX(-50%);
    background: #1f2937;
    color: #fff;
    padding: 8px 12px;
    border-radius: 6px;
    font-size: 12px;
    white-space: nowrap;
    z-index: 100;
  }
  
  .cron-timeline-marker:hover .cron-timeline-tooltip {
    display: block;
  }
  
  /* Day View */
  .cron-day-hour-row {
    display: flex;
    padding: 8px 0;
    border-bottom: 1px solid #f3f4f6;
  }
  
  .cron-day-hour-label {
    width: 60px;
    font-size: 13px;
    color: #6b7280;
    font-weight: 500;
  }
  
  .cron-day-hour-jobs {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  
  .cron-day-job-card {
    padding: 8px 12px;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-left-width: 3px;
    border-radius: 6px;
    cursor: pointer;
    transition: box-shadow 0.2s;
  }
  
  .cron-day-job-card:hover {
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  }
  
  .cron-day-job-name {
    font-size: 13px;
    font-weight: 500;
  }
  
  .cron-day-job-agent {
    font-size: 11px;
    color: #6b7280;
  }
  
  /* Week View */
  .cron-calendar-week {
    display: flex;
    flex-direction: column;
  }
  
  .cron-week-header {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 8px;
    padding-bottom: 8px;
    border-bottom: 1px solid #e5e7eb;
    margin-bottom: 8px;
  }
  
  .cron-week-day-header {
    text-align: center;
    font-size: 13px;
    font-weight: 600;
    color: #6b7280;
  }
  
  .cron-week-body {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 8px;
    min-height: 200px;
  }
  
  .cron-week-day-column {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px;
    background: #f9fafb;
    border-radius: 6px;
  }
  
  .cron-week-job-card {
    padding: 6px 8px;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-left-width: 3px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 11px;
  }
  
  .cron-week-job-time {
    color: #6b7280;
    font-size: 10px;
  }
  
  .cron-week-job-name {
    font-weight: 500;
  }
`;
