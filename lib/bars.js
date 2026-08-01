'use strict';

function renderBar(done, total, width = 10) {
  if (!total || total < 1) return '░'.repeat(width) + ' — (no list yet)';
  const ratio = Math.min(Math.max(done / total, 0), 1);
  const filled = Math.round(ratio * width);
  const pct = Math.round(ratio * 100);
  return '▓'.repeat(filled) + '░'.repeat(width - filled) + ` ${pct}% (${done}/${total})`;
}

function renderPair(task, project) {
  const parts = [];
  if (task && task.total > 0) parts.push('Task ' + renderBar(task.done, task.total));
  if (project && project.total > 0) parts.push('Project ' + renderBar(project.done, project.total));
  return parts.join(' · ');
}

module.exports = { renderBar, renderPair };
