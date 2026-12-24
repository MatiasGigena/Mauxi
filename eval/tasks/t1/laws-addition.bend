
# Which selections on preview p are still current.
def current_on_preview(xs: List<S.Sel>, +p: String) -> List<Bool>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{S.Sel{preview, generation, current, repick}, t}:
      (current && String.eq(preview, p)) <> current_on_preview(t, p)

# LAW: a reload of preview p stales exactly the current selections on p.
law reload_exact:
  for xs: List<S.Sel>
  for +p: String
  {S.Selection.stale_after_reload(xs, p) == current_on_preview(xs, p) : List<Bool>}

# LAW: a reload of preview p never stales a selection on the other preview.
law reload_same_preview:
  for xs: List<S.Sel>
  for +p: String
  {within(S.Selection.stale_after_reload(xs, p), on_preview(xs, p)) == True{} : Bool}
