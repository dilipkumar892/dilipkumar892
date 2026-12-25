/**
 * Standalone Profile Synchronization Script
 * Fetches public GitHub repository data and updates the dynamic project showcase
 * section in README.md between <!-- PROFILE-SYNC:START --> and <!-- PROFILE-SYNC:END -->.
 *
 * Zero dependencies: Uses native Node.js stdlib (fs, path) and built-in global fetch (Node 18+).
 *
 * Usage:
 *   node scripts/sync-profile.js [options]
 *
 * Options (also configurable via env vars):
 *   --user=<login>          GitHub username (env: GITHUB_USERNAME, default: dilipkumar892)
 *   --max-additional=<N>    Max extra public repos beyond core 4 (env: MAX_ADDITIONAL_REPOS, default: 2)
 *   --layout=grid|list      Project showcase layout (env: CARD_LAYOUT, default: grid)
 *   --include-forks         Include forked repositories (env: INCLUDE_FORKS=true)
 *   --include-archived      Include archived repositories (env: INCLUDE_ARCHIVED=true)
 *   --filter-lang=<csv>     Filter extra repos by language, e.g. PowerShell,Python (env: FILTER_LANGUAGES)
 *   --show-updated          Show last-pushed date badge (env: SHOW_UPDATED_DATE=true)
 *   --show-topics           Show up to 3 repo topic badges (env: SHOW_TOPICS=true)
 *   --show-releases         Fetch & show latest GitHub release tag badge (env: SHOW_RELEASES=true)
 *   --pinned                Prioritize GitHub pinned repos via GraphQL when token is set (env: USE_PINNED=true)
 *   --no-summary            Hide live summary badge bar (env: SHOW_SUMMARY=false)
 *   --dry-run               Print generated block without modifying README.md
 *   --allow-offline         Exit 0 and preserve README if GitHub API is unreachable
 *   --help                  Show this help message
 */

const fs = require('fs');
const path = require('path');

const README_PATH = path.join(__dirname, '..', 'README.md');
const START_MARKER = '<!-- PROFILE-SYNC:START -->';
const END_MARKER = '<!-- PROFILE-SYNC:END -->';

function parseBoolEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return /^(1|true|yes|on)$/i.test(raw.trim());
}

function parseIntValue(raw, fallback, min = 0, max = 50) {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseArgs(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(`Usage: node scripts/sync-profile.js [options]

Options:
  --user=<login>          GitHub username (env: GITHUB_USERNAME, default: dilipkumar892)
  --max-additional=<N>    Max additional public repos (0-20, env: MAX_ADDITIONAL_REPOS, default: 2)
  --layout=grid|list      Card layout mode (env: CARD_LAYOUT, default: grid)
  --include-forks         Include forked repos (env: INCLUDE_FORKS=true)
  --include-archived      Include archived repos (env: INCLUDE_ARCHIVED=true)
  --filter-lang=<csv>     Filter extra repos by language list (env: FILTER_LANGUAGES)
  --show-updated          Show last-pushed month/year badge (env: SHOW_UPDATED_DATE=true)
  --show-topics           Show up to 3 GitHub topic tags per repo (env: SHOW_TOPICS=true)
  --show-releases         Show latest release tag badge (env: SHOW_RELEASES=true)
  --pinned                Prioritize GitHub pinned repos via GraphQL (env: USE_PINNED=true)
  --no-summary            Hide live portfolio summary bar (env: SHOW_SUMMARY=false)
  --dry-run               Preview generated HTML without writing README.md
  --allow-offline         Exit 0 if GitHub API fails (preserve existing README)
  --help                  Display this help text`);
    process.exit(0);
  }

  const getFlagValue = (prefix) => {
    const match = argv.find((a) => a.startsWith(`${prefix}=`));
    return match ? match.slice(prefix.length + 1) : undefined;
  };

  const layoutRaw = (getFlagValue('--layout') || process.env.CARD_LAYOUT || 'grid').toLowerCase();
  const layout = layoutRaw === 'list' ? 'list' : 'grid';
  const filterLangRaw = getFlagValue('--filter-lang') ?? process.env.FILTER_LANGUAGES ?? '';
  const filterLanguages = filterLangRaw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return {
    username: (getFlagValue('--user') || process.env.GITHUB_USERNAME || 'dilipkumar892').trim(),
    maxAdditional: parseIntValue(
      getFlagValue('--max-additional') ?? process.env.MAX_ADDITIONAL_REPOS,
      2,
      0,
      20
    ),
    layout,
    includeForks: argv.includes('--include-forks') || parseBoolEnv('INCLUDE_FORKS', false),
    includeArchived: argv.includes('--include-archived') || parseBoolEnv('INCLUDE_ARCHIVED', false),
    filterLanguages,
    showUpdated: argv.includes('--show-updated') || parseBoolEnv('SHOW_UPDATED_DATE', false),
    showTopics: argv.includes('--show-topics') || parseBoolEnv('SHOW_TOPICS', false),
    showReleases: argv.includes('--show-releases') || parseBoolEnv('SHOW_RELEASES', false),
    usePinned: argv.includes('--pinned') || parseBoolEnv('USE_PINNED', false),
    showSummary: !argv.includes('--no-summary') && parseBoolEnv('SHOW_SUMMARY', true),
    dryRun: argv.includes('--dry-run'),
    allowOffline: argv.includes('--allow-offline'),
  };
}

// 4 Core Planned & Featured Projects for Dileep Kumar's profile
const CORE_FEATURED_PROJECTS = [
  {
    slug: 'windows-troubleshooting-toolkit',
    title: 'Windows Troubleshooting Toolkit',
    description:
      'An advanced Windows 10/11 troubleshooting utility for automated system diagnostics, SFC/DISM repairs, event-log triage, network stack resets, and safe recovery workflows.',
    primaryLang: 'PowerShell',
  },
  {
    slug: 'localhost-port-diagnostic-toolkit',
    title: 'Localhost & Port Diagnostic Toolkit',
    description:
      'Lightweight diagnostic utility for local development servers, probing open socket connections, TCP/UDP port conflicts, LAN connectivity, latency benchmarking, and firewall triage.',
    primaryLang: 'PowerShell / C#',
  },
  {
    slug: 'it-support-automation-tools',
    title: 'IT Support Automation Tools',
    description:
      'Enterprise IT operations toolkit: silent application deployments, bulk Active Directory onboarding, workstation provisioning, printer mapping, and automated health telemetry.',
    primaryLang: 'Python',
  },
  {
    slug: 'ai-personal-assistant',
    title: 'AI Personal Assistant',
    description:
      'AI-powered desktop assistant for IT engineers featuring natural language command execution, automated maintenance routines, documentation search, and repetitive task dispatching.',
    primaryLang: 'Python',
  },
];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeBadgeText(value) {
  // Shields.io uses `-` as delimiter, `_` as space, `--` as literal `-`, `__` as literal `_`.
  const escaped = String(value ?? '')
    .replace(/-/g, '--')
    .replace(/_/g, '__');
  return encodeURIComponent(escaped);
}

function safeHttpUrl(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed.replace(/"/g, '%22');
}

function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}

function formatMonthYear(isoDate) {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

async function fetchPublicRepositories(username) {
  const url = `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed&direction=desc`;
  const headers = buildGitHubHeaders(username);

  if (headers.Authorization) {
    console.log('🔑 Authenticated with GitHub Token.');
  } else {
    console.log('⚠️ Running unauthenticated (subject to GitHub 60 req/hr rate limit).');
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`GitHub API returned HTTP ${res.status}: ${res.statusText}`);
    }
    const data = await res.json();
    if (!Array.isArray(data)) {
      throw new Error('Unexpected GitHub API response shape (expected array).');
    }
    return data;
  } catch (err) {
    console.error('❌ Failed to fetch repositories from GitHub API:', err.message);
    return null;
  }
}

function buildGitHubHeaders(username) {
  const headers = {
    'User-Agent': `${username}-profile-sync-bot`,
    Accept: 'application/vnd.github+json',
  };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchPinnedRepoNames(username) {
  const headers = buildGitHubHeaders(username);
  if (!headers.Authorization) {
    console.log('ℹ️ --pinned requested without GITHUB_TOKEN; falling back to REST sorting.');
    return new Set();
  }
  const query = `query($login: String!) {
    user(login: $login) {
      pinnedItems(first: 6, types: REPOSITORY) {
        nodes { ... on Repository { name } }
      }
    }
  }`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { login: username } }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return new Set();
    const payload = await res.json();
    const nodes = payload?.data?.user?.pinnedItems?.nodes || [];
    const names = new Set(nodes.map((n) => n?.name?.toLowerCase()).filter(Boolean));
    console.log(`📌 Retrieved ${names.size} pinned repository name(s) via GraphQL.`);
    return names;
  } catch (err) {
    console.warn(`⚠️ Failed to fetch pinned repos: ${err.message}`);
    return new Set();
  }
}

async function fetchLatestRelease(username, repoName) {
  const url = `https://api.github.com/repos/${encodeURIComponent(username)}/${encodeURIComponent(repoName)}/releases/latest`;
  const headers = buildGitHubHeaders(username);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return data && data.tag_name ? String(data.tag_name) : null;
  } catch {
    return null;
  }
}

function buildOptionalBadges(repo, opts) {
  if (!repo) return '';
  const badges = [];
  const stars = Number(repo.stargazers_count) || 0;
  const forks = Number(repo.forks_count) || 0;
  const issues = Number(repo.open_issues_count) || 0;

  if (stars > 0) {
    badges.push(
      `<img src="https://img.shields.io/badge/Stars-${stars}-FFD700?style=flat-square" alt="Stars" />`
    );
  }
  if (forks > 0) {
    badges.push(
      `<img src="https://img.shields.io/badge/Forks-${forks}-94A3B8?style=flat-square" alt="Forks" />`
    );
  }
  if (issues > 0) {
    badges.push(
      `<img src="https://img.shields.io/badge/Issues-${issues}-F59E0B?style=flat-square" alt="Open Issues" />`
    );
  }
  if (opts.showUpdated) {
    const updated = formatMonthYear(repo.pushed_at || repo.updated_at);
    if (updated) {
      badges.push(
        `<img src="https://img.shields.io/badge/Updated-${escapeBadgeText(updated)}-1E293B?style=flat-square" alt="Updated ${escapeHtml(updated)}" />`
      );
    }
  }
  if (opts.showReleases && repo._latestRelease) {
    badges.push(
      `<img src="https://img.shields.io/badge/Release-${escapeBadgeText(repo._latestRelease)}-22C55E?style=flat-square" alt="Release ${escapeHtml(repo._latestRelease)}" />`
    );
  }
  return badges.length > 0 ? '\n        ' + badges.join('\n        ') : '';
}

function buildTopicRow(repo, opts) {
  if (!opts.showTopics || !repo || !Array.isArray(repo.topics) || repo.topics.length === 0) {
    return '';
  }
  const pills = repo.topics
    .slice(0, 3)
    .map((t) => `<code>#${escapeHtml(t)}</code>`)
    .join(' ');
  return `\n      <p align="center">${pills}</p>`;
}

function buildDemoButton(repo) {
  const demoUrl = repo ? safeHttpUrl(repo.homepage) : null;
  if (!demoUrl) return '';
  return `\n        <a href="${demoUrl}"><img src="https://img.shields.io/badge/Live_Demo-7B2FF7?style=for-the-badge" alt="Live Demo" /></a>`;
}

function buildSummaryBar(repos, repoMap, opts) {
  if (!opts.showSummary) return '';
  const visibleRepos = repos.filter(
    (r) => r && r.name && (opts.includeForks || !r.fork) && (opts.includeArchived || !r.archived)
  );
  const nonMetaRepos = visibleRepos.filter(
    (r) => r.name.toLowerCase() !== opts.username.toLowerCase()
  );
  const activeCoreCount = CORE_FEATURED_PROJECTS.filter((p) => repoMap.has(p.slug)).length;
  const totalStars = nonMetaRepos.reduce((sum, r) => sum + (Number(r.stargazers_count) || 0), 0);
  const languages = new Set(nonMetaRepos.map((r) => r.language).filter(Boolean));

  const badges = [
    `<img src="https://img.shields.io/badge/Public_Repos-${visibleRepos.length}-0078D4?style=flat-square&logo=github&logoColor=white" alt="Public Repos" />`,
    `<img src="https://img.shields.io/badge/Active_Toolkits-${activeCoreCount}%2F${CORE_FEATURED_PROJECTS.length}-00F7FF?style=flat-square" alt="Active Toolkits" />`,
    `<img src="https://img.shields.io/badge/Languages-${languages.size}-7B2FF7?style=flat-square" alt="Languages" />`,
  ];
  if (totalStars > 0) {
    badges.push(
      `<img src="https://img.shields.io/badge/Total_Stars-${totalStars}-FFD700?style=flat-square" alt="Total Stars" />`
    );
  }

  return `<p align="center">\n  ${badges.join('\n  ')}\n</p>\n`;
}

function buildProjectCard(project, matchedRepo, opts) {
  const repoExists = Boolean(matchedRepo);
  const repoUrl = repoExists
    ? safeHttpUrl(matchedRepo.html_url)
    : `https://github.com/${encodeURIComponent(opts.username)}?tab=repositories`;
  const language = repoExists && matchedRepo.language ? matchedRepo.language : project.primaryLang;
  const rawDescription =
    repoExists && matchedRepo.description && matchedRepo.description.trim()
      ? matchedRepo.description.trim()
      : project.description;

  const titleHtml = escapeHtml(project.title);
  const descHtml = escapeHtml(rawDescription);
  const langHtml = escapeHtml(language);
  const langBadge = escapeBadgeText(language);

  const statusBadge = repoExists
    ? `<img src="https://img.shields.io/badge/Status-Active_Repository-00F7FF?style=flat-square&logo=github&logoColor=black" alt="Active Status" />`
    : `<img src="https://img.shields.io/badge/Status-In_Active_Development-7B2FF7?style=flat-square&logo=git&logoColor=white" alt="Roadmap Status" />`;

  const actionButton = repoExists
    ? `<a href="${repoUrl}"><img src="https://img.shields.io/badge/View_Repository-0078D4?style=for-the-badge&logo=github&logoColor=white" alt="View Repository" /></a>`
    : `<a href="${repoUrl}"><img src="https://img.shields.io/badge/Roadmap_Preview-333333?style=for-the-badge&logo=github&logoColor=white" alt="Preview Roadmap" /></a>`;

  return `    <td width="50%" valign="top">
      <h3 align="center">🛠️ ${titleHtml}</h3>
      <p align="center">
        ${statusBadge}
        <img src="https://img.shields.io/badge/Language-${langBadge}-38BDF8?style=flat-square" alt="${langHtml}" />${buildOptionalBadges(matchedRepo, opts)}
      </p>
      <p>${descHtml}</p>${buildTopicRow(matchedRepo, opts)}
      <p align="center">
        ${actionButton}${buildDemoButton(matchedRepo)}
      </p>
    </td>`;
}

function buildAdditionalRepoCard(repo, opts) {
  const language = repo.language || 'Code';
  const rawDesc =
    repo.description && repo.description.trim()
      ? repo.description.trim()
      : 'Engineering repository maintained by Dileep Kumar.';

  const nameHtml = escapeHtml(repo.name);
  const descHtml = escapeHtml(rawDesc);
  const langHtml = escapeHtml(language);
  const langBadge = escapeBadgeText(language);
  const repoUrl = safeHttpUrl(repo.html_url);

  return `    <td width="50%" valign="top">
      <h3 align="center">📦 ${nameHtml}</h3>
      <p align="center">
        <img src="https://img.shields.io/badge/Public_Repo-Live-success?style=flat-square&logo=github&logoColor=white" alt="Live Repo" />
        <img src="https://img.shields.io/badge/Lang-${langBadge}-00F7FF?style=flat-square" alt="${langHtml}" />${buildOptionalBadges(repo, opts)}
      </p>
      <p>${descHtml}</p>${buildTopicRow(repo, opts)}
      <p align="center">
        <a href="${repoUrl}">
          <img src="https://img.shields.io/badge/Explore_Code-0078D4?style=for-the-badge&logo=github&logoColor=white" alt="Explore Code" />
        </a>${buildDemoButton(repo)}
      </p>
    </td>`;
}

function buildListRow(title, url, statusLabel, language, description) {
  const titleCell = url
    ? `<a href="${url}"><strong>${escapeHtml(title)}</strong></a>`
    : `<strong>${escapeHtml(title)}</strong>`;
  return `  <tr>
    <td>${titleCell}</td>
    <td>${escapeHtml(statusLabel)}</td>
    <td><code>${escapeHtml(language)}</code></td>
    <td>${escapeHtml(description)}</td>
  </tr>`;
}

function generateDynamicShowcase(repos, opts) {
  const repoMap = new Map();
  for (const r of repos) {
    if (r && r.name) {
      repoMap.set(r.name.toLowerCase(), r);
    }
  }

  const coreSlugs = new Set(CORE_FEATURED_PROJECTS.map((p) => p.slug));
  const pinnedNames = opts.pinnedNames || new Set();
  const langFilter = new Set(opts.filterLanguages || []);
  const additionalPublicRepos = repos
    .filter(
      (r) =>
        r &&
        r.name &&
        (opts.includeForks || !r.fork) &&
        (opts.includeArchived || !r.archived) &&
        r.name.toLowerCase() !== opts.username.toLowerCase() &&
        !coreSlugs.has(r.name.toLowerCase()) &&
        (langFilter.size === 0 || (r.language && langFilter.has(r.language.toLowerCase())))
    )
    .sort((a, b) => {
      const aPin = pinnedNames.has(a.name.toLowerCase()) ? 1 : 0;
      const bPin = pinnedNames.has(b.name.toLowerCase()) ? 1 : 0;
      if (bPin !== aPin) return bPin - aPin;
      const starDiff = (b.stargazers_count || 0) - (a.stargazers_count || 0);
      if (starDiff !== 0) return starDiff;
      const descDiff = (b.description ? 1 : 0) - (a.description ? 1 : 0);
      if (descDiff !== 0) return descDiff;
      return new Date(b.pushed_at || 0).getTime() - new Date(a.pushed_at || 0).getTime();
    })
    .slice(0, opts.maxAdditional);

  const summaryBar = buildSummaryBar(repos, repoMap, opts);

  if (opts.layout === 'list') {
    const rows = [
      ...CORE_FEATURED_PROJECTS.map((project) => {
        const matched = repoMap.get(project.slug);
        const url = matched
          ? safeHttpUrl(matched.html_url)
          : `https://github.com/${encodeURIComponent(opts.username)}?tab=repositories`;
        const status = matched ? 'Live' : 'Roadmap';
        const lang = matched && matched.language ? matched.language : project.primaryLang;
        const desc = matched && matched.description ? matched.description.trim() : project.description;
        return buildListRow(project.title, url, status, lang, desc);
      }),
      ...additionalPublicRepos.map((repo) =>
        buildListRow(
          repo.name,
          safeHttpUrl(repo.html_url),
          'Live',
          repo.language || 'Code',
          repo.description ? repo.description.trim() : 'Engineering repository maintained by Dileep Kumar.'
        )
      ),
    ];

    return `${START_MARKER}
<!-- Auto-synchronized by GitHub Actions workflow 'profile-sync.yml' -->
${summaryBar}<table width="100%">
  <tr>
    <th>Project</th>
    <th>Status</th>
    <th>Language</th>
    <th>Summary</th>
  </tr>
${rows.join('\n')}
</table>
${END_MARKER}`;
  }

  const cards = [
    ...CORE_FEATURED_PROJECTS.map((p) => buildProjectCard(p, repoMap.get(p.slug), opts)),
    ...additionalPublicRepos.map((r) => buildAdditionalRepoCard(r, opts)),
  ];

  const rows = [];
  for (let i = 0; i < cards.length; i += 2) {
    const left = cards[i];
    const right = cards[i + 1] ?? `    <td width="50%" valign="top"></td>`;
    rows.push(`  <tr>\n${left}\n${right}\n  </tr>`);
  }

  return `${START_MARKER}
<!-- Auto-synchronized by GitHub Actions workflow 'profile-sync.yml' -->
${summaryBar}<table width="100%">
${rows.join('\n')}
</table>
${END_MARKER}`;
}

async function syncProfile() {
  const opts = parseArgs(process.argv.slice(2));

  console.log(`\n========================================`);
  console.log(`🚀 Profile Synchronization Starting...`);
  console.log(`Target: ${opts.username} | Layout: ${opts.layout} | Max extra: ${opts.maxAdditional}`);
  console.log(`Options: forks=${opts.includeForks} archived=${opts.includeArchived} filterLang=[${opts.filterLanguages.join(',')}] updated=${opts.showUpdated} topics=${opts.showTopics} releases=${opts.showReleases} pinned=${opts.usePinned} summary=${opts.showSummary} dryRun=${opts.dryRun}`);
  console.log(`========================================\n`);

  if (!fs.existsSync(README_PATH)) {
    console.error(`❌ README.md not found at path: ${README_PATH}`);
    process.exit(1);
  }

  const currentReadme = fs.readFileSync(README_PATH, 'utf8');
  const startCount = countOccurrences(currentReadme, START_MARKER);
  const endCount = countOccurrences(currentReadme, END_MARKER);

  if (startCount !== 1 || endCount !== 1) {
    console.error(
      `❌ Boundary markers must appear exactly once. Found ${startCount} start and ${endCount} end.`
    );
    process.exit(1);
  }

  const startIndex = currentReadme.indexOf(START_MARKER);
  const endMarkerStart = currentReadme.indexOf(END_MARKER);
  if (endMarkerStart <= startIndex) {
    console.error(`❌ Boundary marker order is invalid: END appears before START.`);
    process.exit(1);
  }

  const repos = await fetchPublicRepositories(opts.username);
  if (repos === null) {
    if (opts.allowOffline) {
      console.warn(`⚠️ GitHub API unavailable (--allow-offline). Preserving existing README content.`);
      return;
    }
    console.error(`❌ Aborting synchronization because GitHub API fetch failed.`);
    process.exit(1);
  }

  console.log(`📦 Retrieved ${repos.length} public repositories for user ${opts.username}.`);

  if (opts.usePinned) {
    opts.pinnedNames = await fetchPinnedRepoNames(opts.username);
  }
  if (opts.showReleases) {
    const targetRepos = repos.filter((r) => r && r.name && !r.archived && r.name.toLowerCase() !== opts.username.toLowerCase());
    await Promise.all(
      targetRepos.map(async (r) => {
        r._latestRelease = await fetchLatestRelease(opts.username, r.name);
      })
    );
  }

  const eol = currentReadme.includes('\r\n') ? '\r\n' : '\n';
  const rawShowcase = generateDynamicShowcase(repos, opts);

  if (opts.dryRun) {
    console.log(`\n--- DRY RUN OUTPUT (README.md not modified) ---\n`);
    console.log(rawShowcase);
    return;
  }

  const updatedShowcase = eol === '\r\n' ? rawShowcase.replace(/\n/g, '\r\n') : rawShowcase;
  const endIndex = endMarkerStart + END_MARKER.length;
  const newReadme = currentReadme.slice(0, startIndex) + updatedShowcase + currentReadme.slice(endIndex);

  if (newReadme === currentReadme) {
    console.log(`ℹ️ README.md is already up to date. No write needed.`);
    return;
  }

  fs.writeFileSync(README_PATH, newReadme, 'utf8');
  console.log(`✅ README.md successfully updated between synchronization markers.`);
  console.log(`\n🎉 Synchronization completed successfully.\n`);
}

syncProfile().catch((err) => {
  console.error(`❌ Fatal synchronization error:`, err);
  process.exit(1);
});
