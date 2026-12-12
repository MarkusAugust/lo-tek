/**
 * That "Preview as" shows the theme as someone with another colour vision
 * would see it, and nothing but the colours.
 *
 * Two things can go wrong without a word. The colours can be wrong: a digit
 * in a matrix, a calculation on the values as they are written and not in
 * linear light, or a browser that reads the filter in its own way. And the
 * filter can miss something: a dialog and a popover are drawn above the page
 * they are in. So squares of known colours are laid in the framed pages, in
 * the page itself, scrolled down, fixed to the window, in a popover and in a
 * modal dialog, and the pixels are compared with the same calculation made
 * here. In Chromium, and on a Mac in WebKit too, which does not draw a filter
 * the same way.
 *
 * The numbers are written here a second time on purpose, and held to what
 * they mean: an eye without one kind of cone gets the same from the colour
 * and from its simulation in the two kinds it has.
 *
 * The choice is the visitor's, as the choice of appearances is: the browser
 * remembers it, "Start again" leaves it, and it is not in the recipe.
 *
 * Run with: bun documentation/scripts/check-theme-vision.ts
 * Requires `documentation/dist` to be built.
 */

import { chromium, webkit } from "playwright"
import { holdTestSlot } from "../../interfaces/scripts/test-slot"
import { site } from "./site"
import { showAppearances, untilOn } from "./theme-page"

type Colour = [number, number, number]
type Matrix = [Colour, Colour, Colour]

const dot = (a: number[], b: number[]) =>
  a.reduce((sum, value, at) => sum + value * b[at], 0)
const times = (matrix: Matrix, colour: number[]) =>
  matrix.map((row) => dot(row, colour)) as Colour

const PROTANOPIA: Matrix = [
  [0.11238, 0.88762, 0],
  [0.11238, 0.88762, 0],
  [0.00401, -0.00401, 1],
]
const DEUTERANOPIA: Matrix = [
  [0.29275, 0.70725, 0],
  [0.29275, 0.70725, 0],
  [-0.02234, 0.02234, 1],
]
const TRITANOPIA: [Matrix, Matrix] = [
  [
    [1.01277, 0.13548, -0.14826],
    [-0.01243, 0.86812, 0.14431],
    [0.07589, 0.805, 0.11911],
  ],
  [
    [0.93678, 0.18979, -0.12657],
    [0.06154, 0.81526, 0.1232],
    [-0.37562, 1.12767, 0.24796],
  ],
]
const LUMINANCE: Colour = [0.2126, 0.7152, 0.0722]

/** The choices as they are read out, with what each makes of a colour in linear light. */
const CHOICES: Record<string, (colour: Colour) => Colour> = {
  "Typical colour vision": (colour) => colour,
  "Protanopia (no red)": (colour) => times(PROTANOPIA, colour),
  "Deuteranopia (no green)": (colour) => times(DEUTERANOPIA, colour),
  "Tritanopia (no blue)": (colour) =>
    times(
      TRITANOPIA[dot([0.03901, -0.02788, -0.01113], colour) >= 0 ? 0 : 1],
      colour,
    ),
  "Achromatopsia (no colour)": (colour) => {
    const grey = dot(LUMINANCE, colour)
    return [grey, grey, grey]
  },
}

/** What the long, middle and short cones get from linear sRGB: Smith and Pokorny (1975), over Judd and Vos's XYZ. */
const CONES: Matrix = [
  [0.17882, 0.43516, 0.04119],
  [0.03456, 0.27155, 0.03867],
  [0.0003, 0.00184, 0.01467],
]
const MISSING: Record<string, number> = {
  "Protanopia (no red)": 0,
  "Deuteranopia (no green)": 1,
  "Tritanopia (no blue)": 2,
}

const linear = (value: number) =>
  value <= 10.31475
    ? value / 255 / 12.92
    : ((value / 255 + 0.055) / 1.055) ** 2.4
const written = (light: number) => {
  const value = Math.min(1, Math.max(0, light))
  return (
    255 *
    (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055)
  )
}

/** The corners of sRGB, its middle, greys, and colours as dark as a dark theme's surfaces. */
const COLOURS: Colour[] = [
  ...[0, 128, 255].flatMap((r) =>
    [0, 128, 255].flatMap((g) => [0, 128, 255].map((b): Colour => [r, g, b])),
  ),
  [17, 18, 18],
  [40, 40, 40],
  [26, 36, 48],
  [51, 27, 28],
  [30, 41, 30],
]
/** Where a square can stand in a page, and what a filter on the page would not reach. */
const PLACES = ["page", "fixed", "popover", "dialog"] as const
const SIDE = 8

/** Runs in a framed page: a row of the colours in every place, with the page scrolled. */
function lay([colours, places, side]: [number[][], readonly string[], number]) {
  const row = (place: string) => {
    const box = document.createElement(place === "dialog" ? "dialog" : "div")
    for (const colour of colours) {
      const square = document.createElement("i")
      square.style.cssText = `flex: none; inline-size: ${side}px; block-size: ${side}px; background: rgb(${colour})`
      box.append(square)
    }
    const top = places.indexOf(place) * side
    box.style.cssText = `box-sizing: border-box; display: flex; position: ${place === "page" ? "absolute" : "fixed"}; inset: ${top + (place === "page" ? window.scrollY : 0)}px auto auto 0; inline-size: auto; max-inline-size: none; margin: 0; padding: 0; border: 0; z-index: 1000`
    return box
  }
  window.scrollTo({ top: 500, behavior: "instant" })
  const boxes = places.map(row)
  document.body.append(...boxes)
  const [, , popover, dialog] = boxes
  popover.popover = "manual"
  popover.showPopover()
  // The backdrop would darken the squares that are not in the dialog.
  const style = document.createElement("style")
  style.textContent = "dialog::backdrop { background: none !important }"
  document.head.append(style)
  ;(dialog as HTMLDialogElement).showModal()
  return window.scrollY
}

/** Runs in the builder: the colour in the middle of every square of a picture. */
async function squares([source, columns, rows, side]: [
  string,
  number,
  number,
  number,
]) {
  const image = new Image()
  image.src = `data:image/png;base64,${source}`
  await image.decode()
  const canvas = document.createElement("canvas")
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("no canvas to read a picture with")
  context.drawImage(image, 0, 0)
  // The picture is of the frame with its border of one pixel.
  const at = (index: number) => 1 + index * side + side / 2
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) => [
      ...context.getImageData(at(column), at(row), 1, 1).data.slice(0, 3),
    ]),
  )
}

let compared = 0

async function look(browser: typeof chromium): Promise<number> {
  const s = await site({ browser, pages: 1 })
  const page = s.page
  const choice = page.getByRole("combobox", { name: "Preview as", exact: true })
  const label = () =>
    choice.evaluate(
      (select: HTMLSelectElement) => select.selectedOptions[0]?.label ?? "",
    )
  const expect = (claim: boolean, description: string) => {
    if (!claim) s.fail(`${browser.name()}: ${description}`)
  }
  /** Whether the browser drew what the calculation gives. */
  const close = (got: number, light: number) =>
    Math.abs(got - written(light)) <= 1.5 ||
    // WebKit keeps eight bits of linear light, and rounds twice: on the
    // way in and on the way out.
    (browser === webkit &&
      Math.abs(linear(got) - Math.min(1, Math.max(0, light))) <= 2 / 255)

  /** Compares every square in both frames with what this choice makes of it. */
  async function drawn(name: string) {
    for (const appearance of ["dark", "light"]) {
      // Both are painted anew, a frame or two after the choice.
      await page.waitForTimeout(200)
      const picture = await page
        .locator(`iframe[data-appearance="${appearance}"]`)
        .screenshot()
      const rows = await page.evaluate(squares, [
        picture.toString("base64"),
        COLOURS.length,
        PLACES.length,
        SIDE,
      ] as [string, number, number, number])
      for (const [row, place] of PLACES.entries()) {
        const wrong = COLOURS.flatMap((colour, column) => {
          const wanted = CHOICES[name](colour.map(linear) as Colour)
          compared += 1
          return wanted.every((light, at) =>
            close(rows[row][column][at], light),
          )
            ? []
            : [
                `${colour} is drawn ${rows[row][column]}, expected ${wanted.map((light) => Math.round(written(light)))}`,
              ]
        })
        expect(
          wrong.length === 0,
          `${name}, the ${appearance} frame, ${place}: ${wrong.length} of ${COLOURS.length} colours are wrong, the first: ${wrong[0]}`,
        )
      }
    }
  }

  return s.run(async () => {
    await s.open("/theme-builder/")
    await showAppearances(page, "both")
    const choices = await choice.locator("option").allTextContents()
    expect(
      JSON.stringify(choices) === JSON.stringify(Object.keys(CHOICES)),
      `the choices are ${choices.join(", ")}, expected ${Object.keys(CHOICES).join(", ")}`,
    )
    expect(
      (await label()) === "Typical colour vision",
      `the page opens as ${await label()}`,
    )

    for (const appearance of ["dark", "light"]) {
      const frame = await page
        .locator(`iframe[data-appearance="${appearance}"]`)
        .elementHandle()
      const content = await frame?.contentFrame()
      await content?.waitForLoadState("load")
      const scrolled = await content?.evaluate(lay, [COLOURS, PLACES, SIDE] as [
        number[][],
        readonly string[],
        number,
      ])
      if (!scrolled) throw new Error(`the ${appearance} frame did not scroll`)
    }
    for (const name of Object.keys(CHOICES)) {
      await choice.selectOption({ label: name })
      await drawn(name)
    }
    // And back, with nothing left of the last one.
    await choice.selectOption({ label: "Typical colour vision" })
    await drawn("Typical colour vision")

    // The visitor's own: not of the recipe, and left by "Start again".
    await choice.selectOption({ label: "Tritanopia (no blue)" })
    expect(
      (await page.locator("[data-recipe]").textContent()) === "{}",
      "the choice of colour vision is in the recipe",
    )
    await page.getByRole("button", { name: "Start again", exact: true }).click()
    await s.open("/theme-builder/")
    const kept = await untilOn(
      page,
      label,
      (now) => now === "Tritanopia (no blue)",
    )
    expect(
      kept === "Tritanopia (no blue)",
      `after "Start again" and another visit the page is shown as ${kept}, expected Tritanopia (no blue)`,
    )
    // What is remembered may not be the page's own writing.
    await page.evaluate(() => {
      for (const [key, value] of Object.entries(localStorage))
        if (value === "tritanopia") localStorage.setItem(key, "x")
    })
    await s.open("/theme-builder/")
    await page.waitForTimeout(500)
    expect(
      (await label()) === "Typical colour vision",
      `with a choice remembered that is none the page is shown as ${(await label()) || "nothing"}`,
    )
  })
}

// What is compared with, before anything is compared with it.
const broken = Object.entries(MISSING).flatMap(([name, missing]) =>
  COLOURS.filter((colour) => {
    const light = colour.map(linear) as Colour
    const [before, after] = [light, CHOICES[name](light)].map((c) =>
      times(CONES, c),
    )
    return before.some(
      (cone, at) => at !== missing && Math.abs(cone - after[at]) > 0.0001,
    )
  }).map((colour) => `${name} changes ${colour} for the cones the eye has`),
)
if (broken.length > 0) {
  console.error(
    `✗ The check has wrong numbers itself:\n${broken.map((b) => `  - ${b}`).join("\n")}`,
  )
  process.exit(1)
}

/*
 * Each browser in a process of its own: after Chromium had been closed in the
 * same one, WebKit quit by itself with exit status 0.
 *
 * WebKit only on a Mac, where it is the engine of Safari. On Linux it did not
 * finish loading the page in 30 seconds in two runs of three in CI. Why has not
 * been found.
 */
const BROWSERS =
  process.platform === "darwin" ? { chromium, webkit } : { chromium }
const [, , only] = process.argv
if (only === undefined) {
  // One run to the machine, as under test-docs.ts: each browser's process
  // finds the slot in its environment, and no other run gets in between.
  await holdTestSlot("the colour vision check")
  for (const name of Object.keys(BROWSERS)) {
    const child = Bun.spawnSync(["bun", import.meta.path, name], {
      env: { ...process.env },
      stdout: "inherit",
      stderr: "inherit",
    })
    if (child.exitCode !== 0) {
      console.error(
        "✗ The theme builder does not show the theme as another colour vision sees it, or the check did not get to look.",
      )
      process.exit(child.exitCode || 1)
    }
  }
} else {
  const browser = { chromium, webkit }[only]
  if (!browser) throw new Error(`"${only}" is not a browser of this check`)
  const code = await look(browser)
  // The guard comes last: every colour, in every place, in two frames, for
  // every choice and back to the first.
  const all =
    COLOURS.length * PLACES.length * 2 * (Object.keys(CHOICES).length + 1)
  if (code === 0 && compared !== all) {
    console.error(
      `✗ The check compared ${compared} colours in ${only} where it has ${all}. It has not looked at everything.`,
    )
    process.exit(1)
  }
  process.exit(code)
}

console.log(
  `✓ "Preview as" draws both frames of the theme builder as each colour vision sees them, with what is fixed, in a popover and in a dialog, in ${Object.keys(BROWSERS).join(" and ")} (${COLOURS.length} colours in each place), and the browser remembers the choice.`,
)
