import { Plugin } from "@opencode/plugin/tui"

import { PLUGIN_ID } from "../shared/constants"

/**
 * TUI entry point.
 *
 * The compact footer status and `/commandcode` command arrive in milestone 9.
 */
export default Plugin.define({
  id: PLUGIN_ID,
  setup() {
    // Wired up in milestone 9.
  },
})
