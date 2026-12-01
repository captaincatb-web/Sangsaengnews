(() => {
  const labels = {
    DELISTED_CONFIRMED: "상장폐지 확인",
    DELISTING_CANDIDATE: "상장폐지 검토 후보",
    FAILED: "확인 실패",
    SKIPPED: "확인 전",
    UNLISTED: "비상장",
    LISTED: "상장",
  };
  const status = document.getElementById("listing-review-status");
  const summary = document.getElementById("listing-review-summary");
  const details = document.getElementById("listing-review-details");
  const rows = document.getElementById("listing-review-rows");
  const formatDate = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul",
  });

  function makeRow(company) {
    const row = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    const link = document.createElement("a");
    link.href = `profile.html#${encodeURIComponent(company.corp)}`;
    link.textContent = company.name;
    name.append(link);
    if (company.stock) {
      const code = document.createElement("small");
      code.textContent = company.stock;
      name.append(code);
    }
    row.append(name);
    row.insertCell().textContent = company.status === "LISTED" && company.kind_listed !== true
      ? "상장 (DART)" : labels[company.status];
    const note = [];
    if (company.status === "LISTED" && company.kind_listed === false) {
      note.push("KIND 현재 목록 확인 필요");
    } else if (company.status === "DELISTING_CANDIDATE" && company.kind_listed && company.delisted_on) {
      note.push("KIND 현재 목록과 폐지 이력에 모두 있음");
    } else if (company.status === "DELISTED_CONFIRMED" && company.delisted_on) {
      note.push(`KIND 폐지일 ${company.delisted_on}`);
    }
    if (company.filings_365d > 0) {
      note.push(`최근 1년 공시 ${company.filings_365d.toLocaleString("ko-KR")}건 · 공급망 유지`);
    }
    row.insertCell().textContent = note.join(" · ") || "—";
    return row;
  }

  fetch("data/listing-review-g7.json", { cache: "no-cache" })
    .then((response) => {
      if (!response.ok) throw new Error();
      return response.json();
    })
    .then(({ checked_at, items }) => {
      if (!checked_at) {
        status.textContent = "첫 상장 상태 검토를 기다리고 있습니다.";
        return;
      }
      const checkedAt = document.createElement("time");
      checkedAt.dateTime = checked_at;
      checkedAt.textContent = formatDate.format(new Date(checked_at)) + " KST";
      status.replaceChildren("최근 검토 ", checkedAt, ` · ${items.length}개 기업`);

      const counts = new Map();
      for (const company of items) counts.set(company.status, (counts.get(company.status) || 0) + 1);
      for (const [key, label] of Object.entries(labels)) {
        if (!counts.has(key)) continue;
        const count = document.createElement("li");
        count.textContent = `${label} ${counts.get(key)}곳`;
        summary.append(count);
      }
      rows.replaceChildren(...items.map(makeRow));
      details.hidden = !items.length;
    })
    .catch(() => {
      status.textContent = "검토 결과를 불러오지 못했습니다.";
    });
})();
