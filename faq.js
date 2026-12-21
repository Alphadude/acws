/**
 * ACWS — Designer & Vendor FAQs Interactive Directory
 * Handles mobile menu drawer, live keyword search across all 63 FAQs,
 * category jump filtering, expand/collapse controls, and deep-link anchor opening.
 */

document.addEventListener('DOMContentLoaded', () => {
  initFaqMobileNav();
  initFaqDirectory();
  openTargetedQuestionFromHash();
});

function initFaqMobileNav() {
  const header = document.querySelector('.header');
  const toggleBtn = document.getElementById('navToggle');
  const nav = document.getElementById('primaryNav');

  if (header) {
    window.addEventListener('scroll', () => {
      header.classList.toggle('scrolled', window.scrollY > 40);
    }, { passive: true });
  }

  if (!toggleBtn || !nav) return;

  const closeMenu = () => {
    toggleBtn.setAttribute('aria-expanded', 'false');
    nav.classList.remove('open');
    document.body.classList.remove('menu-open');
    toggleBtn.textContent = '☰';
  };

  toggleBtn.addEventListener('click', () => {
    const isExpanded = toggleBtn.getAttribute('aria-expanded') === 'true';
    toggleBtn.setAttribute('aria-expanded', String(!isExpanded));
    nav.classList.toggle('open');
    document.body.classList.toggle('menu-open', !isExpanded);
    toggleBtn.textContent = isExpanded ? '☰' : '✕';
  });

  nav.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMenu);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      closeMenu();
    }
  });
}

function initFaqDirectory() {
  const searchInput = document.getElementById('faq-search');
  const clearBtn = document.getElementById('faq-search-clear');
  const resetBtn = document.getElementById('faq-reset-btn');
  const statusEl = document.getElementById('faq-status');
  const expandAllBtn = document.getElementById('faq-expand-all');
  const collapseAllBtn = document.getElementById('faq-collapse-all');
  const emptyState = document.getElementById('faq-empty');
  const groups = Array.from(document.querySelectorAll('.faq-group'));
  const detailsList = Array.from(document.querySelectorAll('.faq-group details'));
  const catPills = Array.from(document.querySelectorAll('.faq-cat-pill'));
  const totalCount = detailsList.length;

  function applyFilter() {
    const rawQuery = (searchInput ? searchInput.value : '').trim();
    const query = rawQuery.toLowerCase();

    if (clearBtn) {
      clearBtn.classList.toggle('is-visible', rawQuery.length > 0);
    }

    let visibleCount = 0;

    groups.forEach(group => {
      const groupItems = Array.from(group.querySelectorAll('details'));
      let groupVisible = 0;

      groupItems.forEach(item => {
        const text = item.textContent.toLowerCase();
        const matches = !query || text.includes(query);
        item.hidden = !matches;
        if (matches) {
          groupVisible++;
          visibleCount++;
          if (query) {
            item.open = true;
          }
        }
      });

      group.hidden = groupVisible === 0;
    });

    if (statusEl) {
      if (!query) {
        statusEl.textContent = `Showing all ${totalCount} Designer & Vendor FAQs`;
      } else {
        statusEl.textContent = `Showing ${visibleCount} of ${totalCount} FAQs matching "${rawQuery}"`;
      }
    }

    if (emptyState) {
      emptyState.hidden = visibleCount > 0;
    }
  }

  function resetSearch() {
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }
    applyFilter();
  }

  if (searchInput) {
    searchInput.addEventListener('input', applyFilter);
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', resetSearch);
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', resetSearch);
  }

  if (expandAllBtn) {
    expandAllBtn.addEventListener('click', () => {
      detailsList.forEach(item => {
        if (!item.hidden) item.open = true;
      });
    });
  }

  if (collapseAllBtn) {
    collapseAllBtn.addEventListener('click', () => {
      detailsList.forEach(item => {
        if (!item.hidden) item.open = false;
      });
    });
  }

  catPills.forEach(pill => {
    pill.addEventListener('click', () => {
      if (searchInput && searchInput.value.trim()) {
        searchInput.value = '';
        applyFilter();
      }
      catPills.forEach(p => p.classList.remove('is-active'));
      pill.classList.add('is-active');
    });
  });

  window.addEventListener('hashchange', openTargetedQuestionFromHash);
  applyFilter();
}

function openTargetedQuestionFromHash() {
  const hash = window.location.hash;
  if (!hash) return;
  const target = document.getElementById(hash.slice(1));
  if (!target) return;

  if (target.tagName.toLowerCase() === 'details') {
    target.open = true;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}
