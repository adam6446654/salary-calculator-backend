# Calculation Rules

The formulas follow corrected TDD Sections 13–14. Base salary annualization is annual; monthly × 12; weekly × working weeks; daily × working days × working weeks; or hourly × weekly hours × working weeks. Gross annual cash is base + bonus + commission.

Scheduled days are working days/week × working weeks. Actual days subtract paid leave without reducing salary. Working hours are weekly hours ÷ working days/week × actual days. Commute time and cost use actual-worked-day ratio. Total committed time is working + overtime + commute hours.

Total compensation is gross cash + employer contribution + benefits. Adjusted value is net income + employer contribution + usable benefit value − commute cost − job expenses. Effective hourly values divide total compensation or adjusted value by committed time.

`decimal.js` uses 40-digit internal precision and half-up rounding. Money responses use two decimals; time quantities use four; rates use twelve. Break-even uses explicit bounds, at most 50 bisections, a 0.01 target-currency tolerance, expansion limits, and a structured non-convergence warning.
