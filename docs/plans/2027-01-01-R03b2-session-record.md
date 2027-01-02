# Session record: R03b2, the crash tests

Session `mydn7p1c-46alyh`, tarlatan v0.3.18, opened on 2027-01-01 from `24ad08c`, closed finished and landed as `8d11f84`. It is the second half of R03b, and it ends step 5 of the first release. It adds tests only. They found no lost or damaged game.

- Task: `docs/plans/2027-01-01-R03b2-crash-tests-task.md`. The owner approved the run through to the push on 2027-01-01.
- Roles: Codex (`gpt-6.2-sol`) implemented and corrected; Claude reviewed.
- Cost: Codex read 4.2 million tokens, almost all cached: 0.5 for the task review, 2.5 for the implementation, and 0.9 and 0.2 for the corrections. Claude cost $1.49 for three code reviews. The estimate was 5 to 15 million and $1 to $3.

| Review | Findings | Disposition |
| --- | --- | --- |
| Task, `mydn2ocu-iojaw5` | 8 major | all accepted and settled in the task |
| A second reader, before the first code review | 8 points | all accepted. Five were corrected in the tests and three in the coordinator's script |
| Code, `mydnzfqi-krc2sq` | 6 major, 1 minor | all accepted and corrected. They are the points of the coordinator's ruling |
| Code, `mydoyxxl-8vg7zk` | 1 blocker, 5 major | all accepted and corrected, with a patch that had passed on GitHub |
| Code, `mydpdtb9-a2hi2e` | 1 minor | overruled: it took a rounded number of the coordinator for the measured one |

## What the tests show

A child process runs Program on a real disk and kills itself on each side of every file call of a save, and in the middle of the write. There are 64 such moments, over a start, an act, a received new game and a received longer copy. After each, the raw bytes are those of a table that the task fixed before the tests were written. The next opening has every answered act, and the same request sent again is recorded once.

Three trials of random kills each interrupt 20 requests. Other tests change, remove or put back the file under an open game, take its name, withhold an answer, hold the lock against a second process, and send a game between two folders after a kill in each.

| Check on GitHub | Result |
| --- | --- |
| `bun run check`, every test (3,326) and timing, on the landed version | passed |
| Planted faults, on the version that differs only in three comments | 12 of 12, each by the test and the assertion meant for it |
| The new tests in a row, on that version | ten rounds on Linux and ten on a Mac, each as two runs of five, all passed |
| The slowest times | aimed tests 7.4 s, random trials 9.5 s, all others under 1 s |

**Not shown.** A kill leaves what the process wrote with the system, so these tests say nothing about a power cut or a missing flush. R01's test of the order of the calls covers the flushes. A program that changes the file between the comparison and the rename can lose its change, as the design says.

## Real games

The coordinator played 24 games of 2010 and 2023 through Program on a disk, act by act: 8,950 events, with 98 openings of the folder and 148 acts taken back and done again. 1,321 of 1,323 plays were entered by a click. The other two were strikeouts with a stolen base or a caught stealing on the same pitch. 6,687 acts were typed pitches, and 480 of them brought their own result. 462 acts were recorded as events. Each file holds exactly the acts that were sent and ends in the real state. 4,626 games were usable, 234 were not, and the 24 were drawn at random.

The task said that a click counts where it gives the same event. Only 10 did, since a real play also says where the ball went. So the script takes a click that leaves the same state. An earlier run of 36 games compared events, and found nothing wrong in the app either. Real games never use the menu that changes a result.

## Two starts at the same moment

The second reader saw that the folder lock can refuse both of two processes that ask for it at the same instant. The design said that one wins. With the real lock, in pairs that were timed to collide, both were refused in 6 of 200 on Linux and in 6 of 200 on a Mac. In no pair did both get it. Nothing is written by a refused start, and a second try works. `src` is unchanged. The choice is the owner's (backlog, "Left by R03b2" 1).

## Checks that failed at some point

- The first build had 2 type errors and 11 lint errors.
- The first correction left out one variable name, which failed 11 tests and the type check. It also had 3 lint errors.
- The first run of the real games failed in two of its twelve parts, because no click gave the same event there.

## What the coordinator got wrong

- Ruling 9 of the task had the same belief as the design, that one of two starts always wins.
- Ruling 4 asked for five random kills inside a save. When the child's artificial pause was gone, 5 to 10 of about 110 kills landed there, so the test would have failed by chance. The requirement is gone, and the aimed kills cover each step.
- Its ruling for the first correction left out one of the reader's eight points, on the harness, which then cost a place in the second.
- Its words on a lint rule could be read both ways, and Codex changed the wrong type.
- The script for planted faults took any failed assertion as proof. One fault was reported for a reason that had nothing to do with it. Each fault now names its test.

## Proposals, none approved

1. A test that needs a number of lucky events is measured on GitHub before the number is fixed.
2. A list of points from a reader is copied into the ruling with a mark for each, so that none is left out.
3. The second reader works before the first code review on every code task. Here its points went into the first correction.
4. Since Codex runs no checks, the coordinator tries the correction on GitHub and sends it as a patch when one round is left.
