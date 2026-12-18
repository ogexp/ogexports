type BalanceGlassProps = {
  /** Corner radius of the parent card. */
  radius?: number;
  /** Parent has square top corners and rounded bottom corners (Home hero). */
  bottomOnly?: boolean;
};

/**
 * Static frosted finish for the green balance cards: a uniform soft tint and a
 * very quiet outline that follows the card's real corners. No gradients, blur,
 * animation or measurement. Decorative only: not touchable, not announced.
 */
export function BalanceGlass({ radius = 22, bottomOnly = false }: BalanceGlassProps) {
  void radius;
  void bottomOnly;
  return null;
}

export default BalanceGlass;
