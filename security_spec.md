# Security Specification — Vértice Finanças

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every financial record (`categories`, `creditCards`, `transactions`, `budgets`, `goals`) lives under `/users/{userId}` and can only be read, queried, created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `email_verified == true` (for writes).
2. **Master Gate**: No subcollection document (`categories`, `creditCards`, `transactions`, `budgets`, `goals`) can be created unless the parent `/users/{userId}` document exists.
3. **Mandatory Subcategories**: Every category MUST contain between 1 and 30 subcategories, and every transaction MUST reference an existing category (`categoryId`) and a valid non-empty `subcategoryId`.
4. **Credit Card Consistency**: Transactions with `paymentMethod == 'credit_card'` MUST reference an existing `creditCardId` owned by the user; non-credit-card transactions MUST have `creditCardId == ''`.
5. **Immutable Identity & Timestamps**: `userId`, `uid`, and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on update MUST strictly equal `request.time`.
6. **Terminal State Locking**: Once a financial goal reaches `status == 'completed'`, it cannot be mutated further (only read or deleted).
7. **Zero Shadow Fields & Bounded Sizes**: Every string has strict length bounds, every enum is allowlisted, every ID matches `^[a-zA-Z0-9_\-]+$`, and every create/update checks `hasOnly` / `affectedKeys().hasOnly`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Read/Write**: User B attempts to read or create `/users/{userA}/transactions/tx1` -> DENIED (`uid != userId`).
2. **Unverified Email Write**: User with `email_verified: false` attempts to create a transaction -> DENIED (`!isVerifiedOwner`).
3. **Shadow Field Injection**: Create category with extra ghost field `isAdmin: true` -> DENIED (`hasOnly` check fails).
4. **Empty Subcategories Array**: Create category with `subcategories: []` -> DENIED (`size() >= 1` fails).
5. **Subcategories Array Overflow**: Create category with 31 subcategories -> DENIED (`size() <= 30` fails).
6. **Orphaned Transaction (Missing Category)**: Create transaction referencing nonexistent `categoryId: "ghost_cat"` -> DENIED (`exists()` check fails).
7. **Orphaned Credit Card Purchase**: Create transaction with `paymentMethod: "credit_card"` and nonexistent `creditCardId: "ghost_card"` -> DENIED (`exists()` check fails).
8. **ID Poisoning**: Create document with 200-character ID or invalid characters `../admin` -> DENIED (`isValidId` fails).
9. **Timestamp Forgery**: Create transaction with client-forged `createdAt` timestamp != `request.time` -> DENIED (`incoming().createdAt == request.time` fails).
10. **Immutable Field Mutation**: Update transaction attempting to change `userId` or `createdAt` -> DENIED (`affectedKeys().hasOnly` & immutability check fail).
11. **Terminal State Violation**: Update a goal whose `existing().status == 'completed'` to change `currentAmount` -> DENIED (`existing().status != 'completed'` fails).
12. **Value Poisoning on Update**: Update budget `limitAmount` with a negative number `-500` or string `"unlimited"` -> DENIED (`isValidBudget(incoming())` fails).
