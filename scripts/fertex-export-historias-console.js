/**
 * READ-ONLY: exporta historias clínicas de Fertex (solo GET).
 * NO hace POST/PUT/DELETE. No toca botones de Grabar/Editar/Eliminar.
 *
 * Uso: logueado en /fertex/home → Console → pegar TODO → Enter
 * Descarga fertex-historias-*.json
 *
 * Requiere haber corrido antes el export de pacientes (usa listPatientsJson).
 */
(function () {
  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms)
    })
  }

  function download(name, obj) {
    var blob = new Blob([JSON.stringify(obj)], { type: 'application/json' })
    var a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(function () {
      URL.revokeObjectURL(a.href)
    }, 5000)
  }

  function parseHistoryHtml(html, patientId) {
    var doc = new DOMParser().parseFromString(html, 'text/html')
    var name = ((doc.querySelector('h1') && doc.querySelector('h1').innerText) || '').trim()
    var rows = []
    var tables = doc.querySelectorAll('table')
    for (var t = 0; t < tables.length; t++) {
      var trs = tables[t].querySelectorAll('tbody tr')
      for (var i = 0; i < trs.length; i++) {
        var cells = Array.prototype.map.call(trs[i].querySelectorAll('td'), function (td) {
          return (td.innerText || '').replace(/\s+/g, ' ').trim()
        })
        if (cells.length >= 2 && /^\d{2}-\d{2}-\d{4}$/.test(cells[0])) {
          var del = trs[i].querySelector('a[href*="delete_medical_history"]')
          var hid = null
          if (del) {
            var m = (del.getAttribute('href') || '').match(/[?&]id=(\d+)/)
            if (m) hid = m[1]
          }
          rows.push({
            externalId: hid,
            date: cells[0],
            description: cells[1],
          })
        }
      }
    }
    return { patientId: String(patientId), name: name, notes: rows }
  }

  async function run(opts) {
    opts = opts || {}
    var delayMs = Number(opts.delayMs || 450)
    var limit = opts.limit != null ? Number(opts.limit) : null

    console.log('[fertex-historias] SOLO LECTURA (GET). No se modifica nada en Fertex.')
    var listRes = await fetch('/fertex/patient/listPatientsJson', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
    })
    if (!listRes.ok) throw new Error('listPatientsJson ' + listRes.status)
    var patients = await listRes.json()
    var ids = patients.map(function (p) {
      return String(p.id)
    })
    if (limit) ids = ids.slice(0, limit)

    var out = {
      exportedAt: new Date().toISOString(),
      mode: 'read-only-GET',
      patientCount: ids.length,
      notes: [],
      errors: [],
    }

    for (var i = 0; i < ids.length; i++) {
      var id = ids[i]
      if (i % 50 === 0) console.log('[fertex-historias] ' + (i + 1) + '/' + ids.length)
      try {
        var r = await fetch('/fertex/patient/medicalHistory?id=' + id, {
          method: 'GET',
          credentials: 'include',
        })
        if (r.status === 503 || r.status === 429) {
          out.errors.push({ id: id, status: r.status })
          await sleep(5000)
          continue
        }
        if (!r.ok) {
          out.errors.push({ id: id, status: r.status })
          continue
        }
        var html = await r.text()
        var parsed = parseHistoryHtml(html, id)
        for (var n = 0; n < parsed.notes.length; n++) {
          out.notes.push({
            patientFertexId: parsed.patientId,
            patientName: parsed.name,
            externalId: parsed.notes[n].externalId,
            date: parsed.notes[n].date,
            description: parsed.notes[n].description,
          })
        }
      } catch (e) {
        out.errors.push({ id: id, error: String(e) })
      }
      await sleep(delayMs)
    }

    out.noteCount = out.notes.length
    var stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    download('fertex-historias-' + stamp + '.json', out)
    console.log('[fertex-historias] listo notes=' + out.noteCount + ' errors=' + out.errors.length)
    return out
  }

  window.fertexExportHistorias = run
  console.log('OK. Ejecutá: fertexExportHistorias()')
  console.log('Prueba corta: fertexExportHistorias({ limit: 20, delayMs: 600 })')
  return run({ delayMs: 450 })
})()
