# Dynamic GHZ in Lean 4 and Qiskit

For every **n ≥ 2** and **every** string of n−1 parity measurements, the corrected, normalized data state equals the exact state produced by the unitary CNOT ladder. This includes relative and global phase in the specified gate conventions.

[Main theorem](lean/DynamicGHZ/MainTheorem.lean) · [Circuit builders](python/ghz_circuits.py) · [Depth data](results/depth.csv)

```lean
theorem dynamic_ghz_eq_unitary_ghz (n : ℕ) (hn : 2 ≤ n) (m : Bitstring (n-1)) :
    renormalize (dynamicGHZ_branch n hn m) = unitaryGHZ n hn
```

Lean reports only `propext`, `Classical.choice` and `Quot.sound`. This proof covers the mathematical protocol. The Python implementation is checked independently on Aer.

## Run

For the prepared local checkout, activate the existing virtual environment and run the verification script.

```sh
source .venv/bin/activate
./verify.sh
```

For a fresh copy, install elan, Git and Python 3.12. The pinned Lean and Mathlib version is 4.33.0. Allow several GB for Mathlib.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
(cd lean && lake exe cache get)
./verify.sh
```

The script checks Lean source files for proof placeholders, builds the library, checks the master theorem's axiom list, runs the tests, then regenerates the table and figure through 50 data qubits. To run just the default 2–30 sweep without overwriting the included 2–50 results, use `python python/benchmark_depth.py --out results/short`.

## What the proof does

1. [State](lean/DynamicGHZ/State.lean) uses complex amplitudes indexed by functions from finite wire indices to bits. Induction on the number of Hadamards gives amplitude (1/√2)ᵏ when all untouched bits are zero.
2. [UnitaryGHZ](lean/DynamicGHZ/UnitaryGHZ.lean) proves the ladder invariant. After k CNOTs, wires 0 through k agree and all later wires are zero. The endpoints have equal positive amplitudes.
3. [Dynamic](lean/DynamicGHZ/Dynamic.lean) derives parallel XOR action from single conditional X gates and selects the measured component using a sequence of Z projectors.
4. [DynamicGHZ](lean/DynamicGHZ/DynamicGHZ.lean) models data and ancillas separately. At fixed data string b, the two CX rounds toggle ancilla i by bᵢ and bᵢ₊₁. A measurement m therefore enforces bᵢ ⊕ bᵢ₊₁ = mᵢ. The two solutions are the prefix XOR string p, starting at zero, and its complement. Each has amplitude 2^(−n/2). XORing p into the data produces the two constant strings.
5. [MainTheorem](lean/DynamicGHZ/MainTheorem.lean) factors each corrected branch into (1/√2)ⁿ⁻¹ times the GHZ state. Multiplication by √(2ⁿ⁻¹) normalizes it. Neither postselection nor a preferred measurement outcome is required.

For example, m = (1, 0, 1) in ascending wire order gives p = (0, 1, 1, 0). The strings 0110 and 1001 become 0000 and 1111. Aer prints the highest register index first.

## Which depth is constant?

![Qiskit depth and parallel depth](results/depth.png)

| Model | Ladder | Dynamic |
|---|---:|---:|
| Protocol stages in Lean | n | 4 |
| Parallel operation layers | n | 5 |
| Qiskit 2.6.3 depth observed for 2 ≤ n ≤ 50 | n | n + 3 |
| Physical qubits before routing | n | 2n − 1 |

Four stages count preparation, parity checks, measurement and correction. The parity checks require **two** CX rounds because each ancilla participates twice. The Lean AST gives this stage a cost of two in `parallelDepth`. These are structural costs for the defined schedules, not a proof of optimal hardware execution time.

Qiskit's depth calculation orders the overlapping classical operands of the conditional blocks. In particular every prefix reads bit zero. The second plot allows simultaneous reads of a measured bit and schedules each correction as soon as its inputs and target are ready. The benchmark computes that schedule from the actual circuit instructions. This assumes unrestricted classical fan-out and excludes XOR evaluation, routing and device latency. Bounded fan-in XOR computation can require logarithmic depth even with a parallel prefix network. The Qiskit builder uses nested XOR expressions.

## Checks and limits

The seeded Aer tests use n = 2, 3, 4, 6, 8. Each circuit gets 2,048 shots for the population check. Only the all-zero and all-one data strings are allowed, with each within five percentage points of half. The phase-sensitive tests compare the ladder and 32 dynamic trajectories per size with exact target vectors to absolute tolerance 10⁻¹², retaining the measured ancillas in the expected joint vector. The 50-qubit sweep constructs circuits and computes depth only. It does not simulate 99-qubit states or run on hardware.
