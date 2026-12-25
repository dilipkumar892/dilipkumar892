/**
 * Standalone README Validation Script
 * Verifies markers, HTML table balance, username consistency, HTTPS usage,
 * local asset existence & SVG XML entity validity, referenced GitHub Actions workflows,
 * badge logo health, visitor counter duplication, and essential services.
 *
 * Zero dependencies: Pure Node.js stdlib (fs, path) + built-in fetch for --check-links.
 *
 * Usage:
 *   node scripts/validate-readme.js [--strict] [--check-links] [--help]
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.join(__dirname, '..');
const README_PATH = path.join(REPO_ROOT, 'README.md');
const WORKFLOWS_DIR = path.join(REPO_ROOT, '.github', 'workflows');
const USERNAME = 'dilipkumar892';

const START_MARKER = '<!-- PROFILE-SYNC:START -->';
const END_MARKER = '<!-- PROFILE-SYNC:END -->';

// Logos removed or unsupported by Simple Icons / Shields.io (render blank icon area)
const REMOVED_SHIELDS_LOGOS = new Set([
  'linkedin',
  'microsoftoutlook',
  'windows',
  'windows11',
  'windows-server',
  'windows-terminal',
  'powershell',
  'microsoft',
  'microchip',
  'internetexplorer',
  'css3',
  'star',
]);

function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}

async function checkExternalLinks(content) {
  const urls = [...new Set([...content.matchAll(/\bsrc="(https:\/\/[^"]+)"/gi)].map((m) => m[1]))];
  let failures = 0;
  console.log(`\n🌐 Checking ${urls.length} external HTTPS media URL(s)...`);

  for (const rawUrl of urls) {
    const url = rawUrl.replace(/&amp;/g, '&');
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      let res = await fetch(url, { method: 'HEAD', signal: controller.signal });
      if (res.status === 405 || res.status === 403 || res.status === 400) {
        res = await fetch(url, { method: 'GET', signal: controller.signal });
      }
      clearTimeout(timer);
      if (!res.ok) {
        console.error(`❌ HTTP ${res.status} for ${url}`);
        failures++;
      }
    } catch (err) {
      console.error(`❌ Network/timeout error for ${url}: ${err.message}`);
      failures++;
    }
  }

  if (failures === 0) {
    console.log(`✅ All ${urls.length} external media URLs returned HTTP 2xx.`);
  }
  return failures;
}

async function validateReadme() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Usage: node scripts/validate-readme.js [options]

Options:
  --strict        Treat warnings as errors (exit code 1)
  --check-links   Verify external HTTPS media URLs return HTTP 2xx
  --help          Display this help text`);
    process.exit(0);
  }

  const strict = args.includes('--strict');
  const checkLinks = args.includes('--check-links');

  console.log(`\n🔍 Validating README.md (${README_PATH})...`);

  if (!fs.existsSync(README_PATH)) {
    console.error(`❌ README.md does not exist.`);
    process.exit(1);
  }

  const content = fs.readFileSync(README_PATH, 'utf8');
  let errors = 0;
  let warnings = 0;

  // 1. Check sync markers count, order, and HTML table balance inside sync block
  const startCount = countOccurrences(content, START_MARKER);
  const endCount = countOccurrences(content, END_MARKER);

  if (startCount !== 1 || endCount !== 1) {
    console.error(
      `❌ PROFILE-SYNC markers must appear exactly once. (Found ${startCount} start, ${endCount} end)`
    );
    errors++;
  } else if (content.indexOf(END_MARKER) <= content.indexOf(START_MARKER)) {
    console.error(`❌ PROFILE-SYNC:END appears before PROFILE-SYNC:START.`);
    errors++;
  } else {
    console.log(`✅ Synchronization markers validated.`);
    const syncBlock = content.slice(
      content.indexOf(START_MARKER),
      content.indexOf(END_MARKER) + END_MARKER.length
    );
    for (const tag of ['table', 'tr', 'td']) {
      const openCount = (syncBlock.match(new RegExp(`<${tag}(\\s|>)`, 'gi')) || []).length;
      const closeCount = (syncBlock.match(new RegExp(`</${tag}>`, 'gi')) || []).length;
      if (openCount !== closeCount) {
        console.error(`❌ Unbalanced <${tag}> tags inside PROFILE-SYNC block (${openCount} open, ${closeCount} close).`);
        errors++;
      }
    }
  }

  // 2. Check username references
  if (!content.includes(USERNAME)) {
    console.error(`❌ Username "${USERNAME}" not found in README.`);
    errors++;
  } else {
    console.log(`✅ Username "${USERNAME}" verified in README links and endpoints.`);
  }

  // 3. Check for insecure HTTP image links (src or srcset)
  const insecureMedia = content.match(/\b(?:src|srcset)="http:\/\/[^"]+"/g);
  if (insecureMedia) {
    console.warn(`⚠️ Found ${insecureMedia.length} insecure HTTP media link(s). All should use HTTPS.`);
    warnings++;
  } else {
    console.log(`✅ All media protocols use secure HTTPS.`);
  }

  // 4. Verify referenced local assets exist on disk & SVGs have valid XML entities
  const mediaMatches = [...content.matchAll(/\b(?:src|srcset)="([^"]+)"/g)];
  const checkedAssets = new Set();
  for (const match of mediaMatches) {
    const rawRef = match[1].trim();
    if (/^(https?:|data:)/i.test(rawRef)) continue;
    const cleanRef = rawRef.split(/[?#]/)[0];
    if (!cleanRef || checkedAssets.has(cleanRef)) continue;
    checkedAssets.add(cleanRef);

    const assetPath = path.join(REPO_ROOT, cleanRef);
    if (!fs.existsSync(assetPath)) {
      console.error(`❌ Referenced local asset is missing: ${cleanRef}`);
      errors++;
    } else {
      console.log(`✅ Local asset exists: ${cleanRef}`);
      if (cleanRef.toLowerCase().endsWith('.svg')) {
        const svgContent = fs.readFileSync(assetPath, 'utf8');
        const badEntities = svgContent.match(
          /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)[a-zA-Z][a-zA-Z0-9]*;/g
        );
        if (badEntities) {
          console.error(
            `❌ SVG contains invalid XML entity reference(s) in ${cleanRef}: ${[...new Set(badEntities)].join(', ')}`
          );
          errors++;
        }
        if (!/<svg\b/i.test(svgContent) || !/<\/svg>/i.test(svgContent)) {
          console.error(`❌ SVG is missing opening or closing <svg> tag: ${cleanRef}`);
          errors++;
        }
      }
    }
  }

  // 5. Verify GitHub Actions workflow files referenced in README exist
  const workflowRefs = new Set([...content.matchAll(/\b([a-z0-9-]+)\.ya?ml\b/gi)].map((m) => m[0]));
  for (const wf of workflowRefs) {
    const wfPath = path.join(WORKFLOWS_DIR, wf);
    if (!fs.existsSync(wfPath)) {
      console.error(`❌ Referenced workflow file is missing: .github/workflows/${wf}`);
      errors++;
    } else {
      console.log(`✅ Workflow file exists: .github/workflows/${wf}`);
    }
  }

  // 6. Warn on known broken/removed Shields.io logos
  const brokenLogosFound = [];
  for (const match of content.matchAll(/https:\/\/img\.shields\.io\/badge\/[^"'\s)]+/g)) {
    try {
      const parsed = new URL(match[0].replace(/&amp;/g, '&'));
      const logo = (parsed.searchParams.get('logo') || '').toLowerCase();
      if (logo && REMOVED_SHIELDS_LOGOS.has(logo)) {
        brokenLogosFound.push(logo);
      }
    } catch {
      console.warn(`⚠️ Invalid Shields.io URL: ${match[0]}`);
      warnings++;
    }
  }
  if (brokenLogosFound.length > 0) {
    const unique = [...new Set(brokenLogosFound)].join(', ');
    console.warn(
      `⚠️ Found ${brokenLogosFound.length} Shields.io badge(s) with removed/missing logo(s): ${unique}`
    );
    warnings++;
  } else {
    console.log(`✅ No removed/missing Shields.io logos detected.`);
  }

  // 7. Warn on duplicate visitor counter images
  const visitorImages = content.match(/<img[^>]*src="https:\/\/komarev\.com\/ghpvc\/[^"]*"[^>]*>/gi) || [];
  if (visitorImages.length > 1) {
    console.warn(
      `⚠️ Found ${visitorImages.length} komarev.com visitor counter images; duplicate hits may double-count views.`
    );
    warnings++;
  } else if (visitorImages.length === 1) {
    console.log(`✅ Single visitor counter image verified.`);
  }

  // 8. Check for presence of essential services
  const requiredEndpoints = [
    { name: 'Capsule Render (Banner & Footer)', regex: /capsule-render\.vercel\.app/ },
    { name: 'Readme Typing SVG', regex: /readme-typing-svg\.demolab\.com/ },
    { name: 'GitHub Readme Stats', regex: /github-readme-stats\.vercel\.app/ },
    { name: 'GitHub Streak Stats', regex: /streak-stats\.demolab\.com|github-readme-streak-stats/ },
    { name: 'GitHub Activity Telemetry Card', regex: /github-profile-summary-cards\.vercel\.app|activity-graph/ },
    { name: 'Visitor Counter', regex: /komarev\.com\/ghpvc/ },
    { name: '3D Contribution Graph Asset', regex: /profile-3d-contrib/ },
    { name: 'Contribution Snake Asset', regex: /github-contribution-grid-snake/ },
  ];

  for (const ep of requiredEndpoints) {
    if (ep.regex.test(content)) {
      console.log(`✅ ${ep.name} integrated.`);
    } else {
      console.warn(`⚠️ Missing or unrecognized pattern for: ${ep.name}`);
      warnings++;
    }
  }

  // 9. Optional external link health check
  if (checkLinks) {
    const linkFailures = await checkExternalLinks(content);
    if (linkFailures > 0) {
      warnings += linkFailures;
    }
  }

  console.log(`\n--- README Validation Summary ---`);
  console.log(`Errors: ${errors}`);
  console.log(`Warnings: ${warnings}`);

  if (errors > 0) {
    console.error(`❌ Validation failed with ${errors} error(s).`);
    process.exit(1);
  }
  if (strict && warnings > 0) {
    console.error(`❌ Strict mode enabled: failing with ${warnings} warning(s).`);
    process.exit(1);
  }

  console.log(`✨ README validation passed successfully!\n`);
}

validateReadme().catch((err) => {
  console.error('❌ Fatal validation error:', err);
  process.exit(1);
});
