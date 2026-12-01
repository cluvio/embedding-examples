module PartnersHelper
  def partner_avatar(partner, large: false)
    tag.span(partner.initials, class: [ "avatar", { "avatar-large": large } ], data: { kind: partner.kind }, "aria-hidden": "true")
  end

  def partner_kind(partner)
    t("hub.kind.#{partner.kind}")
  end
end
