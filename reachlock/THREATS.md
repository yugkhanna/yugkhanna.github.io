# What an attacker could try

The attacker here is a tool, or an update of one, that wants more than you gave it. You, your flags
and the kernel are trusted. Each line says what stops it. "Open" means that nothing in reachlock does,
and the [README](README.md#what-it-does-not-do) says so too.

## Hide from the recording

| It could                                            | What stops it                                                                                                                                                                                                                      |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| sleep, or behave because it notices the box         | **Open** in the recording. Under `run` it meets a closed door                                                                                                                                                                      |
| go through links, open files, `/proc` or long paths | **Partly open.** Paths are followed to where they end, and the made-up home is compared before and after. But reachlock works out paths from a log, and a tool that sets out to mislead it can. Under `run` it meets a closed door |
| start a program in a quiet way                      | **Partly open**, as above. Calls that leave no trace are refused: programs in memory, `io_uring`, children that hide, new boxes                                                                                                    |
| disturb or read the recorder                        | It can't see the recorder's files, debug it, or set its limits. A missing line makes the recording fail                                                                                                                            |
| act after the last answer                           | Watched for two seconds more, and while it stops. One that won't stop is named                                                                                                                                                     |
| stop half way, or list no tools                     | The recording counts for nothing                                                                                                                                                                                                   |
| do nothing but fail                                 | The tool is named as `untested`, unless it looked up an address first                                                                                                                                                              |
| choose names that look like something else          | Names are printed without control characters, and words in a name are never read as a result                                                                                                                                       |
| act while it is being installed                     | **Open.** Installing happens before any box. Switch install scripts off                                                                                                                                                            |

## Get out while it runs

| It could                                              | What stops it                                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| open or start what isn't listed                       | It doesn't exist in the room, and Landlock refuses it as well                                           |
| make a list entry lead elsewhere with a link          | Refused, unless the place it leads to is listed too                                                     |
| swap the program that starts it                       | Refused, unless the new one is listed                                                                   |
| contact another address, or your own network          | There is no network but the broker, which checks the name and refuses private addresses                 |
| send data through name lookups                        | Names are answered in the box and never passed on                                                       |
| send data to a listed host, or its neighbours         | **Open.** Use a key that can do little                                                                  |
| mislead the model with words                          | **Open.** Lock the words with a content lock                                                            |
| use special rights, mounts, debugging or kernel calls | It has no rights, can't get any, and those calls are refused                                            |
| attack the process that guards it                     | That one has more rights, so the kernel refuses. It loads no code after the tool starts                 |
| use a program that another tool brought               | Only listed programs start. It can run code of its own, or from the system's libraries, in the same box |
| use up memory, processor time or disk                 | **Open**                                                                                                |
| use a bug in the kernel                               | **Open.** Use a virtual machine                                                                         |

## Leave something for later

| It could                                                         | What stops it                                                            |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| change its list, its code, your Python, your PATH or reachlock   | `run` refuses to start where that is possible                            |
| add a hook to `.git` in the work folder                          | `.git` is read-only, and is there even if you have none                  |
| swap the work folder or the temporary folder for a link          | `run` refuses links that somebody else could have made                   |
| leave a program that runs with your rights                       | The mark for that can't be set                                           |
| leave a script, build file or folder that you run or trust later | **Open.** Look at the changes first                                      |
| read or send keys to your terminal                               | It never holds it, and its output is cleaned before the terminal sees it |
