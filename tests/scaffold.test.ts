import { describe, expect, it } from "vitest"

import { CommandCodeRpc } from "../src/rpc/index"
import { API_BASE, PANEL_ID, PLUGIN_ID, PROVIDER_BASE_URL } from "../src/shared/constants"

describe("scaffold", () => {
  it("uses one plugin id across surfaces", () => {
    expect(PLUGIN_ID).toBe("commandcode")
    expect(PANEL_ID).toBe("quota")
    expect(CommandCodeRpc.id).toBe(PLUGIN_ID)
  })

  it("points the provider at the Command Code OpenAI-compatible base", () => {
    expect(API_BASE).toBe("https://api.commandcode.ai")
    expect(PROVIDER_BASE_URL).toBe("https://api.commandcode.ai/provider/v1")
  })
})
