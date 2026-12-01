import { Panel, Plugin } from "@opencode/plugin/gui"

import { PANEL_ID, PLUGIN_ID } from "../shared/constants"

/**
 * Desktop GUI entry point.
 *
 * The Panel is a placeholder so the bundle can be built and loaded before the
 * quota cards and model table land.
 */
export default Plugin.define({
  setup(ctx) {
    ctx.add(Panel, {
      id: PANEL_ID,
      region: "side",
      list: () => [
        {
          id: PANEL_ID,
          title: "Command Code",
          pinned: true,
          closable: false as const,
        },
      ],
      render: () => (
        <div style={{ padding: "12px", "font-size": "12px", opacity: 0.7 }}>
          Command Code · {PLUGIN_ID}
        </div>
      ),
    })
  },
})
