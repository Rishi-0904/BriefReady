# Manual claim review

This assessment applies to latest.json with SHA-256 01862abb67752c924e23da7d5d38519ff6df87015befba929084305f5fa99220.

| Assessment | Count |
|---|---:|
| partial | 3 |
| misclassified | 11 |
| supported | 57 |
| non_requirement | 2 |
| unsupported | 2 |

The classifications describe returned confirmed decisions and points. Partial means supported but incomplete. Misclassified means the fact is supported but assigned to the wrong field or category. Non-requirement means the statement is context. Unsupported means the claimed role is not established by the source. Claims can repeat across decisions and points, so counts are not unique facts.

## Findings

- bakery message 1, decision deliverables — partial. Website is supported, but the five-page count is omitted.
- bakery message 1, decision features — misclassified. Menu and contact form are supported. Page count is scope structure.
- bakery message 1, point Page Count — misclassified. Page count describes deliverable structure.
- finance message 1, decision deliverables — partial. Website is supported, but the named pages are omitted.
- finance message 1, decision features — misclassified. Home and Contact and the page count describe deliverable structure.
- finance message 1, point Page Count — misclassified. Page count describes deliverable structure.
- finance message 1, point Page Names — misclassified. Page names describe deliverable structure.
- finance message 1, point Industry Topic — non_requirement. Finance is the topic, not an actionable requirement.
- finance message 2, decision content — partial. Provider is identified but the content and branding details are omitted.
- conflicting-dates message 1, point Date Decision Status — non_requirement. The decision is explicitly unmade. This is review context.
- scope-change message 2, decision features — misclassified. Four pages describes the revised deliverable.
- scope-change message 2, decision constraints — misclassified. Replacement is a proposed scope change, not a constraint.
- scope-change message 2, point Page Count — misclassified. Page count describes the revised deliverable.
- scope-change message 2, point Scope Replacement — misclassified. Replacement is a proposed scope change.
- ownership message 1, decision constraints — misclassified. Before launch qualifies the copy review responsibility.
- ownership message 1, decision acceptance — unsupported. Copy review is stated, but no completion acceptance criterion is defined.
- ownership message 1, point Copy Review Timing — unsupported. Review timing does not define acceptance criteria.
- ownership message 1, point Review Timing — misclassified. Before launch qualifies the copy review responsibility.

The full claim list and evidence are in manual-audit.json. Manual judgments are one reviewer’s interpretation of synthetic examples.
