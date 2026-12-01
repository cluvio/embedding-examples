module MenusHelper
  # A disclosure menu: a <details>, so it works without JavaScript. The menu controller also closes
  # it on Escape and on a click outside.
  def menu(label:, trigger:, compact: false, &panel)
    actions = "pointerdown@document->menu#closeOutside keydown.esc@document->menu#close"
    tag.details(class: "menu", data: { controller: "menu", action: actions }) do
      summary = tag.summary(class: [ "menu-trigger", { "menu-trigger-compact": compact } ], "aria-label": label) do
        safe_join([ trigger, icon(:chevron_down, class: "chevron") ])
      end
      summary + tag.div(class: "menu-panel", &panel)
    end
  end
end
