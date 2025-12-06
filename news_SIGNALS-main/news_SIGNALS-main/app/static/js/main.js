document.addEventListener('DOMContentLoaded', () => {
    fetchStats();
    fetchData();
    setupModalHandlers();

    // Refresh every 30 seconds
    setInterval(() => {
        fetchStats();
        fetchData();
    }, 30000);

    // Modal Close Handler
    document.querySelector('.close-modal').addEventListener('click', () => {
        document.getElementById('detail-modal').style.display = 'none';
    });

    window.addEventListener('click', (event) => {
        const modal = document.getElementById('detail-modal');
        if (event.target === modal) {
            modal.style.display = 'none';
        }
    });

    document.getElementById('refresh-btn').addEventListener('click', async () => {
        const btn = document.getElementById('refresh-btn');
        const icon = btn.querySelector('i');

        // Animation
        icon.classList.add('fa-spin');
        btn.disabled = true;
        btn.style.opacity = '0.7';

        try {
            const response = await fetch('/api/refresh', { method: 'POST' });
            const res = await response.json();
            if (res.status === 'success') {
                setTimeout(() => {
                    fetchStats();
                    fetchData();
                    icon.classList.remove('fa-spin');
                    btn.disabled = false;
                    btn.style.opacity = '1';
                }, 2000);
            } else {
                alert('Refresh failed: ' + res.message);
                icon.classList.remove('fa-spin');
                btn.disabled = false;
                btn.style.opacity = '1';
            }
        } catch (error) {
            console.error('Error refreshing:', error);
            icon.classList.remove('fa-spin');
            btn.disabled = false;
            btn.style.opacity = '1';
        }
    });
});

let currentData = [];

async function fetchStats() {
    try {
        const response = await fetch('/api/stats');
        const data = await response.json();

        document.getElementById('stat-risk').textContent = data.high_risk;
        document.getElementById('stat-opportunity').textContent = data.opportunity;
        document.getElementById('stat-events').textContent = data.major_events;
        document.getElementById('stat-total').textContent = data.total_articles;
        if (data.last_updated) {
            document.getElementById('last-updated').textContent = 'Last Updated: ' + data.last_updated;
        }
    } catch (error) {
        console.error('Error fetching stats:', error);
    }
}

let impactChart = null;
let opsChart = null;

async function fetchData() {
    try {
        const response = await fetch('/api/data');
        const data = await response.json();
        currentData = data; // Store globally

        updateFeed(data);
        updateCharts(data);
        updateSignals(data);
    } catch (error) {
        console.error('Error fetching data:', error);
    }
}

function setupModalHandlers() {
    // National Activity Card
    const nationalCard = document.getElementById('list-national').closest('.card');
    nationalCard.addEventListener('click', () => openDetailModal('national'));

    // Operational Environment Card
    const operationalCard = document.getElementById('list-operational').closest('.card');
    operationalCard.addEventListener('click', () => openDetailModal('operational'));

    // Risk & Opportunity Card
    const riskCard = document.getElementById('list-risk').closest('.card');
    riskCard.addEventListener('click', () => openDetailModal('risk'));
}

function openDetailModal(type) {
    const modal = document.getElementById('detail-modal');
    const title = document.getElementById('modal-title');
    const body = document.getElementById('modal-body');

    modal.style.display = 'block';
    body.innerHTML = '';

    let items = [];

    if (type === 'national') {
        title.textContent = 'National Activity Indicators';
        items = currentData.filter(d => d.event_flag && d.event_flag !== 'Normal' && d.event_flag !== 'nan');
        // Group by Event Flag
        renderGroupedItems(body, items, 'event_flag');
    } else if (type === 'operational') {
        title.textContent = 'Operational Environment Indicators';
        items = currentData.filter(d => d.operational_tag && d.operational_tag !== 'general');
        // Group by Operational Tag
        renderGroupedItems(body, items, 'operational_tag');
    } else if (type === 'risk') {
        title.textContent = 'Risk & Opportunity Insights';
        items = currentData.filter(d => {
            const imp = (d.impact_level || '').toLowerCase();
            return imp.includes('risk') || imp.includes('opportunity');
        });
        // Group by Impact Level
        renderGroupedItems(body, items, 'impact_level');
    }
}

function renderGroupedItems(container, items, groupField) {
    if (items.length === 0) {
        container.innerHTML = '<p style="color: var(--text-secondary);">No indicators found for this category.</p>';
        return;
    }

    // Grouping logic
    const groups = {};
    items.forEach(item => {
        // Handle comma-separated tags if necessary, but keep simple for now
        const key = item[groupField] || 'Uncategorized';
        if (!groups[key]) groups[key] = [];
        groups[key].push(item);
    });

    Object.keys(groups).sort().forEach(groupName => {
        const section = document.createElement('div');
        section.className = 'modal-section';

        const h3 = document.createElement('h3');
        h3.innerHTML = `<i class="fa-solid fa-layer-group" style="font-size: 0.9em; opacity: 0.7;"></i> ${groupName}`;
        section.appendChild(h3);

        groups[groupName].forEach(item => {
            const div = document.createElement('div');
            div.style.cssText = 'padding: 1rem; background: rgba(255,255,255,0.03); border-radius: 8px; margin-bottom: 0.5rem; border: 1px solid var(--border);';
            div.innerHTML = `
                <div style="font-weight: 500; margin-bottom: 0.25rem;">${item.Title}</div>
                <div style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 0.5rem;">${item.Summary}</div>
                <div style="display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--text-muted);">
                    <span>${item.Source}</span>
                    <a href="${item.Link}" target="_blank" style="color: var(--accent);">Read Source <i class="fa-solid fa-external-link-alt"></i></a>
                </div>
            `;
            section.appendChild(div);
        });

        container.appendChild(section);
    });
}

function updateSignals(data) {
    if (!data) return;

    // 1. National Activity (Major Events / Emerging)
    const nationalItems = data.filter(d => d.event_flag && d.event_flag !== 'Normal' && d.event_flag !== 'nan');
    renderSignalList('list-national', nationalItems.slice(0, 5), 'event_flag');

    // 2. Operational Environment (Tags != general)
    const operationalItems = data.filter(d => d.operational_tag && d.operational_tag !== 'general');
    renderSignalList('list-operational', operationalItems.slice(0, 5), 'operational_tag');

    // 3. Risk & Opportunity (Impact contains Risk or Opportunity)
    // Sort by absolute impact score to get most significant
    const riskOppItems = data.filter(d => {
        const imp = (d.impact_level || '').toLowerCase();
        return imp.includes('risk') || imp.includes('opportunity');
    }).sort((a, b) => Math.abs(b.impact_score) - Math.abs(a.impact_score));
    renderSignalList('list-risk', riskOppItems.slice(0, 5), 'impact_level');
}

function renderSignalList(elementId, items, badgeField) {
    const list = document.getElementById(elementId);
    list.innerHTML = '';

    if (items.length === 0) {
        list.innerHTML = '<div style="color: var(--text-muted); font-size: 0.8rem; font-style: italic;">No active indicators</div>';
        return;
    }

    items.forEach(item => {
        const row = document.createElement('div');
        row.style.cssText = 'padding: 0.75rem 0; border-bottom: 1px solid var(--border-color); font-size: 0.9rem;';

        let badgeColor = '#64748b';
        const badgeText = item[badgeField];

        // Simple badge logic
        if (badgeText.includes('Risk')) badgeColor = '#ef4444';
        else if (badgeText.includes('Opportunity')) badgeColor = '#22c55e';
        else if (badgeText.includes('Major')) badgeColor = '#f59e0b';
        else if (badgeText !== 'general') badgeColor = '#3b82f6';

        row.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.25rem;">
                <span style="font-weight: 500; color: var(--text-primary); line-height: 1.3;">${item.Title}</span>
            </div>
            <div style="display: flex; gap: 0.5rem; align-items: center; margin-top: 0.4rem;">
                <span style="background: ${badgeColor}20; color: ${badgeColor}; font-size: 0.7rem; padding: 2px 6px; border-radius: 4px; font-weight: 600;">
                    ${badgeText}
                </span>
                <span style="font-size: 0.75rem; color: var(--text-muted);">${item.Source}</span>
            </div>
        `;
        list.appendChild(row);
    });
}

function updateFeed(data) {
    const container = document.getElementById('feed-container');
    container.innerHTML = '';

    if (!data || data.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 2rem; color: var(--text-secondary);">
                <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; margin-bottom: 1rem;"></i>
                <p>Waiting for intelligence data... Click "Refresh" to trigger an immediate scan.</p>
            </div>
        `;
        return;
    }

    // Sort by impact score absolute value descending (most important first)
    const sortedData = data.sort((a, b) => Math.abs(b.impact_score) - Math.abs(a.impact_score)).slice(0, 20);

    sortedData.forEach(item => {
        const div = document.createElement('div');
        div.className = 'feed-item';

        const impactClass = `impact-${item.impact_level.toLowerCase().replace(' ', '-')}`;

        div.innerHTML = `
            <div class="feed-header">
                <span class="source-badge">${item.Source}</span>
                <span class="impact-badge ${impactClass}">${item.impact_level}</span>
            </div>
            <div class="feed-title">${item.Title}</div>
            <div class="feed-summary">${item.Summary}</div>
            <div class="feed-footer">
                <div class="tags">
                    <span class="tag">${item.operational_tag}</span>
                    ${item.event_flag !== 'Normal' ? `<span class="tag" style="background: rgba(245, 158, 11, 0.2); color: #f59e0b;">${item.event_flag}</span>` : ''}
                </div>
                <a href="${item.Link}" target="_blank" style="color: var(--accent); text-decoration: none;"><i class="fa-solid fa-external-link-alt"></i></a>
            </div>
        `;
        container.appendChild(div);
    });
}

function updateCharts(data) {
    // Impact Distribution
    const impactCounts = {};
    data.forEach(d => {
        impactCounts[d.impact_level] = (impactCounts[d.impact_level] || 0) + 1;
    });

    const impactLabels = ["High Risk", "Risk", "Neutral", "Opportunity", "High Opportunity"];
    const impactValues = impactLabels.map(l => impactCounts[l] || 0);

    const ctxImpact = document.getElementById('impactChart').getContext('2d');

    if (impactChart) {
        impactChart.data.datasets[0].data = impactValues;
        impactChart.update();
    } else {
        impactChart = new Chart(ctxImpact, {
            type: 'doughnut',
            data: {
                labels: impactLabels,
                datasets: [{
                    data: impactValues,
                    backgroundColor: [
                        '#ef4444', // High Risk
                        'rgba(239, 68, 68, 0.6)', // Risk
                        '#94a3b8', // Neutral
                        'rgba(34, 197, 94, 0.6)', // Opportunity
                        '#22c55e'  // High Opportunity
                    ],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: { color: '#94a3b8' }
                    }
                }
            }
        });
    }

    // Operational Categories
    const opsCounts = {};
    data.forEach(d => {
        const tags = d.operational_tag.split(', ');
        tags.forEach(t => {
            if (t !== 'general') {
                opsCounts[t] = (opsCounts[t] || 0) + 1;
            }
        });
    });

    const opsLabels = Object.keys(opsCounts);
    const opsValues = Object.values(opsCounts);

    const ctxOps = document.getElementById('opsChart').getContext('2d');

    if (opsChart) {
        opsChart.data.labels = opsLabels;
        opsChart.data.datasets[0].data = opsValues;
        opsChart.update();
    } else {
        opsChart = new Chart(ctxOps, {
            type: 'bar',
            data: {
                labels: opsLabels,
                datasets: [{
                    label: 'Count',
                    data: opsValues,
                    backgroundColor: '#3b82f6',
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: '#334155' },
                        ticks: { color: '#94a3b8' }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: '#94a3b8' }
                    }
                },
                plugins: {
                    legend: { display: false }
                }
            }
        });
    }
}

