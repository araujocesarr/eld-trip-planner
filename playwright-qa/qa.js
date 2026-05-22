const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = 'http://localhost:80'
const SS = path.join(__dirname, 'screenshots')
fs.mkdirSync(SS, { recursive: true })

const ROUTES = [
  {
    id: '1_short_no_break',
    label: 'Short haul — sin breaks (Indy→Columbus→Pittsburgh)',
    current: 'Indianapolis, IN', pickup: 'Columbus, OH', dropoff: 'Pittsburgh, PA', cycle: '0',
    expect: { minDays: 1, maxDays: 2, driveLo: 5.5, driveHi: 8.0, fuelStops: 0, hasBreak: false, hasOvernightRest: false },
  },
  {
    id: '2_forces_break',
    label: '30-min break obligatorio (Dallas→OKC→KC)',
    current: 'Dallas, TX', pickup: 'Oklahoma City, OK', dropoff: 'Kansas City, MO', cycle: '0',
    expect: { minDays: 1, maxDays: 2, driveLo: 8.5, driveHi: 11.0, fuelStops: 0, hasBreak: true, hasOvernightRest: false },
  },
  {
    id: '3_overnight_rest',
    label: 'Overnight rest mid-trip (Atlanta→Charlotte→Philly)',
    current: 'Atlanta, GA', pickup: 'Charlotte, NC', dropoff: 'Philadelphia, PA', cycle: '0',
    expect: { minDays: 2, maxDays: 3, driveLo: 14.0, driveHi: 17.0, fuelStops: 0, hasBreak: true, hasOvernightRest: true },
  },
  {
    id: '4_high_cycle',
    label: 'Ciclo alto cycle=55 (Chicago→STL→Nashville)',
    current: 'Chicago, IL', pickup: 'St. Louis, MO', dropoff: 'Nashville, TN', cycle: '55',
    expect: { minDays: 2, maxDays: 3, driveLo: 9.0, driveHi: 13.0, fuelStops: 0, hasBreak: true, hasOvernightRest: true },
  },
  {
    id: '5_fuel_stop_1',
    label: 'Fuel stop — Denver→LA (Chicago→Denver→LA)',
    current: 'Chicago, IL', pickup: 'Denver, CO', dropoff: 'Los Angeles, CA', cycle: '0',
    expect: { minDays: 3, maxDays: 5, driveLo: 30.0, driveHi: 40.0, fuelStops: 1, hasBreak: true, hasOvernightRest: true },
  },
  {
    id: '6_fuel_stop_2',
    label: 'Fuel stop — SLC→Dallas (Seattle→SLC→Dallas)',
    current: 'Seattle, WA', pickup: 'Salt Lake City, UT', dropoff: 'Dallas, TX', cycle: '0',
    expect: { minDays: 3, maxDays: 5, driveLo: 35.0, driveHi: 48.0, fuelStops: 1, hasBreak: true, hasOvernightRest: true },
  },
  {
    id: '7_validation_numbers',
    label: 'Validación — números rechazados',
    current: '123', pickup: 'Chicago, IL', dropoff: 'Nashville, TN', cycle: '0',
    expect: { shouldFail: true },
  },
  {
    id: '8_validation_cycle',
    label: 'Validación — cycle fuera de rango (99)',
    current: 'Chicago, IL', pickup: 'Indianapolis, IN', dropoff: 'Nashville, TN', cycle: '99',
    expect: { shouldFail: true },
  },
]

function pass(msg) { return `  ✅ ${msg}` }
function fail(msg) { return `  ❌ ${msg}` }
function warn(msg) { return `  ⚠️  ${msg}` }
function info(msg) { return `  ℹ️  ${msg}` }

async function fillAndSubmit(page, route) {
  await page.goto(BASE, { waitUntil: 'networkidle' })

  // Fill current location with autocomplete avoidance
  await page.locator('input[name="current_location"]').fill(route.current)
  await page.keyboard.press('Escape')

  await page.locator('input[name="pickup_location"]').fill(route.pickup)
  await page.keyboard.press('Escape')

  await page.locator('input[name="dropoff_location"]').fill(route.dropoff)
  await page.keyboard.press('Escape')

  await page.locator('input[name="current_cycle_used"]').fill(route.cycle)
  await page.locator('button[type="submit"]').click()
}

async function testRoute(page, route, results) {
  const lines = [`\n${'─'.repeat(60)}`, `Route ${route.id}: ${route.label}`]

  await fillAndSubmit(page, route)

  // ── Validation-failure routes ────────────────────────────────
  if (route.expect.shouldFail) {
    await page.waitForTimeout(600)
    const errors = await page.locator('.text-red-500').count()
    const resultVisible = await page.locator('text=Trip Summary').isVisible().catch(() => false)

    if (errors > 0 && !resultVisible) {
      lines.push(pass(`Validation blocked submission — ${errors} error(s) shown`))
      results.passed++
    } else if (resultVisible) {
      lines.push(fail('Invalid input was accepted and trip was calculated'))
      results.failed++
    } else {
      lines.push(warn('No error shown but no result either — check manually'))
      results.warnings++
    }
    await page.screenshot({ path: path.join(SS, `${route.id}.png`), fullPage: false })
    return lines
  }

  // ── Normal routes ────────────────────────────────────────────
  // Wait for results (API call + render)
  try {
    await page.waitForSelector('text=Trip Summary', { timeout: 30000 })
  } catch {
    lines.push(fail('Timeout — no Trip Summary appeared after 30s'))
    results.failed++
    await page.screenshot({ path: path.join(SS, `${route.id}_timeout.png`) })
    return lines
  }

  await page.waitForTimeout(1500) // let map tiles + SVG render

  // ── Trip Summary checks ──────────────────────────────────────
  const summaryText = await page.locator('.space-y-2').first().innerText().catch(() => '')
  const daysMatch = summaryText.match(/Days Required\s*(\d+)/)
  const days = daysMatch ? parseInt(daysMatch[1]) : null

  if (days !== null && days >= route.expect.minDays && days <= route.expect.maxDays) {
    lines.push(pass(`Days: ${days} (expected ${route.expect.minDays}–${route.expect.maxDays})`))
    results.passed++
  } else {
    lines.push(fail(`Days: ${days} (expected ${route.expect.minDays}–${route.expect.maxDays})`))
    results.failed++
  }

  // ── Map checks ───────────────────────────────────────────────
  const mapVisible = await page.locator('.leaflet-container').isVisible()
  lines.push(mapVisible ? pass('Map rendered') : fail('Map not visible'))
  mapVisible ? results.passed++ : results.failed++

  // Fuel stop markers in map legend/stops
  const mapHTML = await page.locator('.leaflet-container').innerHTML().catch(() => '')
  const fuelMarkersInMap = (mapHTML.match(/⛽/g) || []).length
  if (route.expect.fuelStops === 0) {
    lines.push(fuelMarkersInMap === 0 ? pass('No fuel stops (correct — legs < 1000mi)') : warn(`Unexpected ${fuelMarkersInMap} fuel marker(s) in map`))
    fuelMarkersInMap === 0 ? results.passed++ : results.warnings++
  } else {
    if (fuelMarkersInMap >= route.expect.fuelStops) {
      lines.push(pass(`Fuel stop marker(s) on map: ${fuelMarkersInMap}`))
      results.passed++
    } else {
      lines.push(fail(`Expected ≥${route.expect.fuelStops} fuel marker(s), found ${fuelMarkersInMap}`))
      results.failed++
    }
  }

  // ── Log sheet checks ─────────────────────────────────────────
  const svgVisible = await page.locator('svg').first().isVisible()
  lines.push(svgVisible ? pass('SVG log sheet rendered') : fail('SVG not visible'))
  svgVisible ? results.passed++ : results.failed++

  // Day tabs (multi-day trips)
  if (days > 1) {
    const tabCount = await page.locator('button[class*="rounded-t"]').count()
    lines.push(tabCount >= days ? pass(`Day tabs: ${tabCount} tabs for ${days}-day trip`) : fail(`Only ${tabCount} tabs for ${days} days`))
    tabCount >= days ? results.passed++ : results.failed++
  }

  // 30-min break in remarks
  const remarksText = await page.locator('svg text').allInnerTexts().catch(() => [])
  const allText = remarksText.join(' ')
  const hasBreakRemark = allText.includes('break') || allText.includes('Break')
  if (route.expect.hasBreak) {
    lines.push(hasBreakRemark ? pass('30-min break visible in remarks') : warn('Expected 30-min break remark not found on Day 1'))
    hasBreakRemark ? results.passed++ : results.warnings++
  }

  // Overnight rest (check tabs > 1 and Day 2 has driving)
  if (route.expect.hasOvernightRest && days >= 2) {
    const dayTabs = await page.locator('button[class*="rounded-t"]').all()
    let day2Drive = null
    if (dayTabs.length >= 2) {
      await dayTabs[1].click()
      await page.waitForTimeout(400)
      const totalsTexts = await page.locator('.text-2xl').allInnerTexts()
      day2Drive = parseFloat(totalsTexts[2]) // driving is 3rd column
    }
    if (day2Drive !== null && day2Drive > 0) {
      lines.push(pass(`Overnight rest confirmed — Day 2 driving: ${day2Drive}h`))
      results.passed++
    } else if (day2Drive === 0) {
      lines.push(warn(`Day 2 driving = 0h (post-trip rest only — may be correct)`))
      results.warnings++
    }
    // Switch back to day 1
    if (dayTabs.length >= 1) await dayTabs[0].click()
  }

  // ── Totals integrity (each day must sum to 24.0) ─────────────
  const allTabs = await page.locator('button[class*="rounded-t"]').all()
  const tabsToCheck = allTabs.length > 0 ? allTabs : [null]
  let totalsDriving = 0
  let totalsOk = true

  for (let i = 0; i < tabsToCheck.length; i++) {
    if (tabsToCheck[i]) await tabsToCheck[i].click()
    await page.waitForTimeout(300)
    const nums = await page.locator('.text-2xl').allInnerTexts()
    const vals = nums.map(parseFloat).filter(n => !isNaN(n))
    if (vals.length >= 4) {
      const daySum = vals.slice(0, 4).reduce((a, b) => a + b, 0)
      totalsDriving += vals[2] // driving column
      if (Math.abs(daySum - 24.0) > 0.15) {
        lines.push(fail(`Day ${i + 1} totals sum = ${daySum.toFixed(2)}h (expected 24.0)`))
        results.failed++
        totalsOk = false
      }
    }
  }
  if (totalsOk) {
    const totalDrive = totalsDriving
    const driveOk = totalDrive >= route.expect.driveLo && totalDrive <= route.expect.driveHi
    lines.push(pass(`All days sum to 24.0h`))
    results.passed++
    lines.push(driveOk
      ? pass(`Total driving: ${totalDrive.toFixed(1)}h (expected ${route.expect.driveLo}–${route.expect.driveHi}h)`)
      : fail(`Total driving: ${totalDrive.toFixed(1)}h (expected ${route.expect.driveLo}–${route.expect.driveHi}h)`))
    driveOk ? results.passed++ : results.failed++
  }

  // Switch back to day 1 for screenshot
  if (allTabs.length > 0) await allTabs[0].click()
  await page.waitForTimeout(400)

  // ── FROM field in header ─────────────────────────────────────
  const svgTexts = (await page.locator('svg text').allInnerTexts().catch(() => [])).filter(Boolean)
  const fromText = svgTexts.find(t => t && t.includes(route.current.split(',')[0]))
  lines.push(fromText ? pass(`FROM field shows "${fromText.trim()}"`) : warn('FROM field may be empty or missing city name'))
  fromText ? results.passed++ : results.warnings++

  // ── Screenshot ───────────────────────────────────────────────
  await page.screenshot({ path: path.join(SS, `${route.id}.png`), fullPage: false })
  lines.push(info(`Screenshot → screenshots/${route.id}.png`))

  return lines
}

;(async () => {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  await page.setViewportSize({ width: 1400, height: 900 })

  const results = { passed: 0, failed: 0, warnings: 0 }
  const allLines = []

  for (const route of ROUTES) {
    const lines = await testRoute(page, route, results)
    allLines.push(...lines)
    lines.forEach(l => console.log(l))
  }

  await browser.close()

  const total = results.passed + results.failed
  console.log('\n' + '═'.repeat(60))
  console.log(`QA COMPLETE — ${results.passed}/${total} checks passed  |  ${results.failed} failed  |  ${results.warnings} warnings`)
  console.log('Screenshots saved to playwright-qa/screenshots/')
  console.log('═'.repeat(60))

  process.exit(results.failed > 0 ? 1 : 0)
})()
