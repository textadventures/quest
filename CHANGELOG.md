# Changelog

## [6.3.0-beta.1](https://github.com/textadventures/quest/compare/v6.2.0...v6.3.0-beta.1) (2027-01-02)


### Features

* **Editor:** open games from textadventures.co.uk's online editor in one click ([#3589](https://github.com/textadventures/quest/issues/3589)) ([bb90ada](https://github.com/textadventures/quest/commit/bb90ada4f7bdc6c17876016d282f198909243c5d))
* load a save during qv play with /restore ([#3580](https://github.com/textadventures/quest/issues/3580)) ([f87128d](https://github.com/textadventures/quest/commit/f87128d0192da797c6940bedb564324d66becdf7))
* open games attached to forum posts in the player and editor, including zips ([#3581](https://github.com/textadventures/quest/issues/3581)) ([4e29e52](https://github.com/textadventures/quest/commit/4e29e52f615da0917707f6bcb0fa083cb5f4f205))
* query a .quest file from disk without holding it in memory ([#3564](https://github.com/textadventures/quest/issues/3564)) ([67877c2](https://github.com/textadventures/quest/commit/67877c2ebff4841c25b619a5cf3435fb55e1edcf))
* show status attributes in qv play when they change ([#3579](https://github.com/textadventures/quest/issues/3579)) ([65c17d9](https://github.com/textadventures/quest/commit/65c17d9a4274ed29ce1fcd384776d1019ef57482))
* stop for a key press in qv play when the game waits for one ([#3594](https://github.com/textadventures/quest/issues/3594)) ([53e1ce7](https://github.com/textadventures/quest/commit/53e1ce7f675cef73273a71a70abbbe5b592ca654))


### Bug Fixes

* **Desktop:** stop an error showing when a game is on a network share ([#3545](https://github.com/textadventures/quest/issues/3545)) ([2dcc5ac](https://github.com/textadventures/quest/commit/2dcc5ac6cfda82421e9957e223fb9c458d0a709a))
* **Editor:** don't lose an edit made while the game is being saved ([#3568](https://github.com/textadventures/quest/issues/3568)) ([acb9a2c](https://github.com/textadventures/quest/commit/acb9a2c52ca588197618d695e9698b7f308b1149))
* **Editor:** keep the Verbs and Attributes splitters where they were left ([#3551](https://github.com/textadventures/quest/issues/3551)) ([da27db7](https://github.com/textadventures/quest/commit/da27db7937dc8aef381c64e32203f7bed80bb0f3))
* **Editor:** list timers in the timer script commands' picker ([#3563](https://github.com/textadventures/quest/issues/3563)) ([b2cdf49](https://github.com/textadventures/quest/commit/b2cdf495c1184d879cca1a2547caab9bc3fbaa31))
* **Editor:** make the "Move to" dialogs readable in dark mode ([#3561](https://github.com/textadventures/quest/issues/3561)) ([3f43f4d](https://github.com/textadventures/quest/commit/3f43f4d8d80028123aa88e7c56f170983f7739b7))
* **Editor:** wrap long expressions in multi-line script fields ([#3599](https://github.com/textadventures/quest/issues/3599)) ([e6a83b1](https://github.com/textadventures/quest/commit/e6a83b13edae95c3305956748b0574f3b7da78f4))
* give a clear error for text in single quotes ([#3539](https://github.com/textadventures/quest/issues/3539)) ([b361348](https://github.com/textadventures/quest/commit/b36134842cbe15bbd95bd3b93a1d39d3d70dedb1))
* **Player:** correct broken messages and commands in the game languages ([#3610](https://github.com/textadventures/quest/issues/3610)) ([469d702](https://github.com/textadventures/quest/commit/469d702d12bf13b153066cf790c758c025d94a9d))
* **Player:** give whole numbers from &lt;&lt;, &gt;&gt;, &, | and ~ in expressions ([#3538](https://github.com/textadventures/quest/issues/3538)) ([54d4381](https://github.com/textadventures/quest/commit/54d4381278f42e8a2f9973529c17ed6c04f24cef))
* **Player:** leave &lt;noscript&gt; text out of transcripts ([#3577](https://github.com/textadventures/quest/issues/3577)) ([bfba947](https://github.com/textadventures/quest/commit/bfba94794fbfe3c87e2b8e6c43fc9834b4423844))
* **Player:** only let the player give things they're carrying ([#3607](https://github.com/textadventures/quest/issues/3607)) ([95fd930](https://github.com/textadventures/quest/commit/95fd930b289c6f0545b30c60cba60dd40b881891))
* **Player:** restart games with their own JavaScript in a fresh page ([#3596](https://github.com/textadventures/quest/issues/3596)) ([c942e80](https://github.com/textadventures/quest/commit/c942e80d967f4c8d9288b5dc8fd982291b1e0ca7))
* **Player:** show the Continue button when the command bar is hidden ([#3548](https://github.com/textadventures/quest/issues/3548)) ([59366e4](https://github.com/textadventures/quest/commit/59366e4b689c2c33dc700c2959e5a56f7f8e119f))
* **Player:** translate the clothing messages into every game language ([#3616](https://github.com/textadventures/quest/issues/3616)) ([e22f46f](https://github.com/textadventures/quest/commit/e22f46f183e784c65f76062aa513c77039a16262))
* **Player:** translate the player's own text into every game language ([#3614](https://github.com/textadventures/quest/issues/3614)) ([96d48cf](https://github.com/textadventures/quest/commit/96d48cf4c0ec509a6596e2d705f4fa0ef026370d))
* **Player:** translate the remaining messages into every game language ([#3624](https://github.com/textadventures/quest/issues/3624)) ([1b3c7cb](https://github.com/textadventures/quest/commit/1b3c7cbfed2a365e0d16fd91899c1c699923a019))
* **Player:** UNLOCK x WITH its key unlocks it ([#3618](https://github.com/textadventures/quest/issues/3618)) ([88fb29d](https://github.com/textadventures/quest/commit/88fb29d2be8da66b3488c94bf7bebc781ea7b889))
* print each row of an HTML table on its own line in qv and walkthrough output ([#3578](https://github.com/textadventures/quest/issues/3578)) ([656868b](https://github.com/textadventures/quest/commit/656868bc404049332a4b599c418464a1c9c26b29))
* show a game's language in the app's own language ([#3530](https://github.com/textadventures/quest/issues/3530)) ([0dc4651](https://github.com/textadventures/quest/commit/0dc4651a3f8d90dc27ef3f51b1202db483dad677))


### Miscellaneous Chores

* move on to 6.3 after the 6.2.0 release ([#3526](https://github.com/textadventures/quest/issues/3526)) ([1de6c47](https://github.com/textadventures/quest/commit/1de6c4709fa4f237a9ecf999e83f81453de5023a))

## [6.2.0](https://github.com/textadventures/quest/compare/v6.2.0-beta.7...v6.2.0) (2026-12-23)

The first stable release of Quest Viva 6.2, with everything from the 6.2 betas: a map of your rooms in the editor, a Preview beside the editor that can replay your moves after a change, walkthroughs that check the game's output, errors that say where they happened, your own pictures on the player's map, panes and room descriptions you can put in order, "Before command" scripts, and playing with a game controller. See [What's new in Quest Viva 6.2](https://questviva.com/whats-new/#quest-viva-62) for the full story, and the [changelog](https://github.com/textadventures/quest/blob/main/CHANGELOG.md) for every change in the 6.2.0 betas.

Games saved in 6.2 can't be opened or played in Quest Viva 6.1 or earlier. Games you've already published aren't affected.

Changes since 6.2.0-beta.7:


### Features

* **Player:** answer "Which do you mean?" by typing a word from an option ([#3498](https://github.com/textadventures/quest/issues/3498)) ([a76459f](https://github.com/textadventures/quest/commit/a76459f60dada40731223cce09f6dba60e1829ec))
* qv wraps game text between words to fit the terminal ([#3497](https://github.com/textadventures/quest/issues/3497)) ([81690fb](https://github.com/textadventures/quest/commit/81690fb15bafaa841ab672438bd5af6164f40845))


### Bug Fixes

* **Editor:** Add Room in "room" puts the new room in that room ([#3496](https://github.com/textadventures/quest/issues/3496)) ([be04b43](https://github.com/textadventures/quest/commit/be04b430252aa844145300ccee88949d6839c23c))
* **Editor:** closing the link picker no longer logs an error ([#3522](https://github.com/textadventures/quest/issues/3522)) ([bbf961c](https://github.com/textadventures/quest/commit/bbf961c2f04f4a701ba653599f50d4b6c3e6133d))
* **Editor:** let the Verbs and Attributes splitters use a wide screen ([#3519](https://github.com/textadventures/quest/issues/3519)) ([13cd8d2](https://github.com/textadventures/quest/commit/13cd8d2db6dcd2ba9da2ef5a6180e14e10e079ba))
* **Editor:** Print's textbox moves below its label when its text wraps ([#3520](https://github.com/textadventures/quest/issues/3520)) ([c031d03](https://github.com/textadventures/quest/commit/c031d0314dea41c510f888260cfc4c68094632fa))
* **Player:** a timer no longer scrolls past a long turn that's still scrolling into view ([#3506](https://github.com/textadventures/quest/issues/3506)) ([7f7bc17](https://github.com/textadventures/quest/commit/7f7bc179199e51089b6564b97bfe1b15f183a870))
* **Player:** transcript includes commands when command echo is off ([#3503](https://github.com/textadventures/quest/issues/3503)) ([1fb7cb3](https://github.com/textadventures/quest/commit/1fb7cb34bc7f3021c5b45abb100a5da15fea1e77))
* **Player:** transcripts and prompts carry over properly when a game restarts or loads a save ([#3505](https://github.com/textadventures/quest/issues/3505)) ([1c546c4](https://github.com/textadventures/quest/commit/1c546c46b73885f5f30a446027e0a68fa294e0b3))

## [6.2.0-beta.7](https://github.com/textadventures/quest/compare/v6.2.0-beta.6...v6.2.0-beta.7) (2026-12-18)


### Features

* **Editor:** Copy for forum, to share a script on the forum as a code block ([#3487](https://github.com/textadventures/quest/issues/3487)) ([cee65bd](https://github.com/textadventures/quest/commit/cee65bd3e3009ab3811f5e1dae2c42d413324a81))
* **Editor:** IsCurrentCommand, so a script can tell which command the player just ran ([#3482](https://github.com/textadventures/quest/issues/3482)) ([8ef880c](https://github.com/textadventures/quest/commit/8ef880cb9defad1bd998849230070100bd05868c))
* **Editor:** show the score out of a maximum score ([#3483](https://github.com/textadventures/quest/issues/3483)) ([0547ad2](https://github.com/textadventures/quest/commit/0547ad293127433e015b1b4ebb2d473eeff37c4b))


### Bug Fixes

* **Editor:** a local draft open in two tabs no longer loses one tab's changes ([#3485](https://github.com/textadventures/quest/issues/3485)) ([c74d248](https://github.com/textadventures/quest/commit/c74d248414f52692432765346ec5c0cdd6dc1ba0))
* **Editor:** keep Settings switches full width when their label wraps ([#3489](https://github.com/textadventures/quest/issues/3489)) ([24b5b4f](https://github.com/textadventures/quest/commit/24b5b4f659c496e1cac172e92cabef4d45ceecc3))
* **Editor:** Print's textbox and the script editor's row buttons no longer overlap ([#3491](https://github.com/textadventures/quest/issues/3491)) ([8bf7f0a](https://github.com/textadventures/quest/commit/8bf7f0ae1254f5301d5d4ff8d51e0f9634c3f9f9))
* **Editor:** the script selection toolbar fits a phone again ([#3490](https://github.com/textadventures/quest/issues/3490)) ([b55e392](https://github.com/textadventures/quest/commit/b55e392c659af84b7547563aa57baf78bbd71a9b))
* **Editor:** tidy the script's ⋯ menu ([#3488](https://github.com/textadventures/quest/issues/3488)) ([5cf5b14](https://github.com/textadventures/quest/commit/5cf5b145ffca31a6a7bd5570512c10b1f85912a9))

## [6.2.0-beta.6](https://github.com/textadventures/quest/compare/v6.2.0-beta.5...v6.2.0-beta.6) (2026-12-17)


### Features

* **Editor:** branch a walkthrough from any step ([#3473](https://github.com/textadventures/quest/issues/3473)) ([97ac376](https://github.com/textadventures/quest/commit/97ac376b544cc940f16468387a1d1f09ea9a8225))
* **Editor:** choose the order of objects in the panes and lists ([#3479](https://github.com/textadventures/quest/issues/3479)) ([2bace5b](https://github.com/textadventures/quest/commit/2bace5b231ede224170bb4546e6af760a18eb3ea))
* **Editor:** open a docs page's example game in the editor ([#3480](https://github.com/textadventures/quest/issues/3480)) ([53f37ac](https://github.com/textadventures/quest/commit/53f37ac5df14a223332d6cfc531d93520e3b0e6b))
* **Editor:** Preview remembers whether to open in the pane or a new tab ([#3478](https://github.com/textadventures/quest/issues/3478)) ([94b01da](https://github.com/textadventures/quest/commit/94b01dabc6b553e50ab7e452cb6e0905463673e4))
* **Editor:** save a Preview as a walkthrough, and replay after a walkthrough's Play ([#3471](https://github.com/textadventures/quest/issues/3471)) ([447ee6e](https://github.com/textadventures/quest/commit/447ee6ef93e6a9a9329def5e4672cacf32134815))
* **Editor:** show whether a local draft is backed up ([#3450](https://github.com/textadventures/quest/issues/3450)) ([17f3a22](https://github.com/textadventures/quest/commit/17f3a226c8f8a6fd3696f2abdc8016a1ebea0315))
* **Editor:** sort attributes by clicking a column header ([#3443](https://github.com/textadventures/quest/issues/3443)) ([3f391d8](https://github.com/textadventures/quest/commit/3f391d8f2f559a57548bcca7bc5a4dc39e41ccfa))
* **Editor:** walkthroughs remember their output, and mark the first step that changed ([#3472](https://github.com/textadventures/quest/issues/3472)) ([be17040](https://github.com/textadventures/quest/commit/be170407516d920849d45a48dcbd6fc274630b62))
* **Player:** a pane of the game's own that lists objects like the Inventory pane ([#3474](https://github.com/textadventures/quest/issues/3474)) ([75a6610](https://github.com/textadventures/quest/commit/75a6610e6c2023f31cd411bfd4736419d551b690))
* **Player:** let authors set a background picture for the map ([#3448](https://github.com/textadventures/quest/issues/3448)) ([fffee9c](https://github.com/textadventures/quest/commit/fffee9c53b438eb2bf1fdaa5eea70782029666d9))
* **Player:** let authors set the map's starting zoom ([#3444](https://github.com/textadventures/quest/issues/3444)) ([36e4575](https://github.com/textadventures/quest/commit/36e4575529954fb2d53257e6d20b4452c9eb80d4))
* **Player:** let authors use a picture for the player on the map ([#3445](https://github.com/textadventures/quest/issues/3445)) ([14c9669](https://github.com/textadventures/quest/commit/14c9669c4e299d20ece1142e955a1a44b665aa58))
* **Player:** say what called the script when a play-test error happens ([#3477](https://github.com/textadventures/quest/issues/3477)) ([ace37d4](https://github.com/textadventures/quest/commit/ace37d48a9c15e8038ef2c2bc8bb77b5e144f3be))
* show the game's own object panes in qv serve and qv mcp ([#3476](https://github.com/textadventures/quest/issues/3476)) ([8bec24d](https://github.com/textadventures/quest/commit/8bec24d8c4d3f6cbe2a42d7d5cb52270730afe1b))


### Bug Fixes

* **Editor:** add a button to remove a picture or file setting ([#3468](https://github.com/textadventures/quest/issues/3468)) ([9b82019](https://github.com/textadventures/quest/commit/9b82019f6e68a99356664f67a02e120d848d158d))
* **Editor:** fix the "Not backed up" chip's accessibility and narrow layout ([#3458](https://github.com/textadventures/quest/issues/3458)) ([ad465b5](https://github.com/textadventures/quest/commit/ad465b5d02fd4c9541dbff4331852b680103a5bb))
* **Editor:** show a picture again after its file is replaced ([#3469](https://github.com/textadventures/quest/issues/3469)) ([54d7677](https://github.com/textadventures/quest/commit/54d76778d91cb4e80c2bd0ce4f2da5903d5cc6b9))
* **Player:** scroll to a timer's output when the player is at the end ([#3440](https://github.com/textadventures/quest/issues/3440)) ([f29cbb5](https://github.com/textadventures/quest/commit/f29cbb50b07bca6a459c2bf904e27a247bd52664))

## [6.2.0-beta.5](https://github.com/textadventures/quest/compare/v6.2.0-beta.4...v6.2.0-beta.5) (2026-12-13)


### Features

* link to the textadventures.co.uk forum instead of GitHub Discussions ([#3438](https://github.com/textadventures/quest/issues/3438)) ([1c09668](https://github.com/textadventures/quest/commit/1c09668fadccff403fb4adbffbcee1df49ad6878))
* **Player:** link to textadventures.co.uk's report form from a game's page ([#3414](https://github.com/textadventures/quest/issues/3414)) ([4bac5a5](https://github.com/textadventures/quest/commit/4bac5a560532e169388a7a0d5e3208e9f4411e7e))


### Bug Fixes

* **Editor:** a script still shows its old version after the game reloads from a change outside the editor ([#3435](https://github.com/textadventures/quest/issues/3435)) ([903e430](https://github.com/textadventures/quest/commit/903e4300ed053b3276a23298f41e2086660ee3a1))
* **Editor:** add a turn script for the whole game from the toolbar and the tree ([#3436](https://github.com/textadventures/quest/issues/3436)) ([d653459](https://github.com/textadventures/quest/commit/d653459c855b379099d41cbf3719561546b9ff2c))
* **Editor:** Code view reads curly quotes around a string as straight quotes ([#3433](https://github.com/textadventures/quest/issues/3433)) ([e0426cc](https://github.com/textadventures/quest/commit/e0426cc52dab5c6a9cbfc6be4bfe85e8c9cfcbf7))
* **Editor:** Code view reports a command with the wrong arguments instead of keeping it as unparsed text ([#3434](https://github.com/textadventures/quest/issues/3434)) ([249c3d7](https://github.com/textadventures/quest/commit/249c3d7257909a5851e51a76217dfffb84b18d84))
* **Editor:** give a map conflict on a level no room is on a level of its own ([#3406](https://github.com/textadventures/quest/issues/3406)) ([c53f555](https://github.com/textadventures/quest/commit/c53f55569ed87ac802645e1d9cb174c47fc91174))
* **Editor:** Open in new tab from the Preview pane carries on from where the pane's game is ([#3429](https://github.com/textadventures/quest/issues/3429)) ([0c57928](https://github.com/textadventures/quest/commit/0c579285cbcf148520f8cd64119d3430251fb94b))
* **Player:** keep a loaded map picture's root styling, and its &lt;style&gt; to itself ([#3409](https://github.com/textadventures/quest/issues/3409)) ([ad844d7](https://github.com/textadventures/quest/commit/ad844d74a410a2fcd8962fe0af91ee23219afa31))
* **Player:** keep a Quest 5 game's own page width ([#3397](https://github.com/textadventures/quest/issues/3397)) ([2120f77](https://github.com/textadventures/quest/commit/2120f77d884dc2c820c5b7a38ee855bb2862f893))
* **Player:** keep an unmatched { as text and go on processing the text after it ([#3404](https://github.com/textadventures/quest/issues/3404)) ([99a2ee3](https://github.com/textadventures/quest/commit/99a2ee3de83f8f041fde5360ee2cb77306ab8327))
* **Player:** leave a fading section out of saves, and don't click on a two-finger tap ([#3405](https://github.com/textadventures/quest/issues/3405)) ([4933f06](https://github.com/textadventures/quest/commit/4933f06613d59c0bf8e2ba25d00410abaf70e25f))
* **Player:** list objects in the game file's order again, as Quest 5 did ([#3416](https://github.com/textadventures/quest/issues/3416)) ([61c9910](https://github.com/textadventures/quest/commit/61c991092000e3fe10e81cb34569b12cce2a0733))
* **Player:** list objects in the order they arrived again, keeping a worn garment in place ([#3417](https://github.com/textadventures/quest/issues/3417)) ([f03c44b](https://github.com/textadventures/quest/commit/f03c44b8dded3bc19d4de1ca8f02d99e09b75627))
* **Player:** play a game file under an unrecognised extension as ASLX ([#3410](https://github.com/textadventures/quest/issues/3410)) ([9c51720](https://github.com/textadventures/quest/commit/9c517201915e82a9da0464dfda698549f865daad))
* **Player:** play a Quest 4 game that includes a library of its own ([#3437](https://github.com/textadventures/quest/issues/3437)) ([4425109](https://github.com/textadventures/quest/commit/4425109b698d8c52d53b383bede8f48a7ecb6550))
* **Player:** undoing a move of an object with no parent puts it back ([#3428](https://github.com/textadventures/quest/issues/3428)) ([9af2043](https://github.com/textadventures/quest/commit/9af204368e39b780049260528ad4475c5a587998))
* **Player:** undoing a move puts the object back in its old place ([#3426](https://github.com/textadventures/quest/issues/3426)) ([8838ebf](https://github.com/textadventures/quest/commit/8838ebf0d0a2aae020f584571af0213b65d55f36))
* retry qv preview's bind when another process takes its free port first ([#3399](https://github.com/textadventures/quest/issues/3399)) ([1bd311c](https://github.com/textadventures/quest/commit/1bd311c46b4df805fe5f6b9f386a20385c3662f5))

## [6.2.0-beta.4](https://github.com/textadventures/quest/compare/v6.2.0-beta.3...v6.2.0-beta.4) (2026-12-06)


### Features

* **Player:** a docs-example mode without Save or the light or dark choice ([#3316](https://github.com/textadventures/quest/issues/3316)) ([93ff307](https://github.com/textadventures/quest/commit/93ff307242793dd054386b2f727f679654973065))


### Bug Fixes

* clear script errors instead of raw .NET ones for list, dictionary and function-call mistakes ([#3339](https://github.com/textadventures/quest/issues/3339)) ([94ecc65](https://github.com/textadventures/quest/commit/94ecc65c10044eb3df8e1a20af9ed97acc7094b0))
* close the .quest archive after loading, and skip an empty &lt;javascript src&gt; ([#3333](https://github.com/textadventures/quest/issues/3333)) ([6231adc](https://github.com/textadventures/quest/commit/6231adc4e355743b867a513951ecacf94782aec6))
* **Desktop:** a failed game no longer offers a pick that couldn't save ([#3362](https://github.com/textadventures/quest/issues/3362)) ([143e837](https://github.com/textadventures/quest/commit/143e837b208a0de2a01a58a459e8e7cdeb44357d))
* **Desktop:** a game can no longer keep opening links in the player's browser ([#3381](https://github.com/textadventures/quest/issues/3381)) ([5fe0645](https://github.com/textadventures/quest/commit/5fe06458a908334f226301ad2bf22479177f9462))
* **Desktop:** a game can no longer keep raising the Transcript Viewer over the player ([#3378](https://github.com/textadventures/quest/issues/3378)) ([51ab330](https://github.com/textadventures/quest/commit/51ab330ac72c76570fc7963a4b6e12861c2e5bf0))
* **Desktop:** a game can no longer reach another game's saves ([#3341](https://github.com/textadventures/quest/issues/3341)) ([a3a6f6c](https://github.com/textadventures/quest/commit/a3a6f6c5de931ff3d94e5119ef500493f92258cc))
* **Desktop:** a game can no longer reach the Transcript Viewer's bridge ([#3354](https://github.com/textadventures/quest/issues/3354)) ([366dce0](https://github.com/textadventures/quest/commit/366dce02a2019fc35fa708b2daf4dee17dc8c3cb))
* **Desktop:** a game can no longer read the editor's project through the Preview window's handoff ([#3374](https://github.com/textadventures/quest/issues/3374)) ([022e581](https://github.com/textadventures/quest/commit/022e58133125567efd458d2ad30f7c07b9306508))
* **Desktop:** a game can no longer take over another window's local-play handoff ([#3357](https://github.com/textadventures/quest/issues/3357)) ([e12ae01](https://github.com/textadventures/quest/commit/e12ae0156d13bffdfbeeea70f58540acbddb86db))
* **Desktop:** a local game's channel now lives exactly as long as its window ([#3367](https://github.com/textadventures/quest/issues/3367)) ([a6dfe04](https://github.com/textadventures/quest/commit/a6dfe04799b92ed02eb42f8fbcd821a263fa910c))
* **Desktop:** clicking view transcript brings an open Transcript Viewer forward ([#3385](https://github.com/textadventures/quest/issues/3385)) ([7e00eaa](https://github.com/textadventures/quest/commit/7e00eaa815e0f2c30dab5c3778f3b68a50e2a074))
* **Desktop:** keep player windows on the player's own pages ([#3325](https://github.com/textadventures/quest/issues/3325)) ([948485f](https://github.com/textadventures/quest/commit/948485f6863f0745d4ff0dffc8719129b7987ce3))
* **Desktop:** open local games keep loading their files when the editor closes or reloads ([#3375](https://github.com/textadventures/quest/issues/3375)) ([ad9668b](https://github.com/textadventures/quest/commit/ad9668b053202c78bdb113da60ede653df603ecf))
* **Desktop:** show the new-version banner on Create and game pages too ([#3344](https://github.com/textadventures/quest/issues/3344)) ([44fb062](https://github.com/textadventures/quest/commit/44fb062608d2c41dc5b1498089393f626afc9edf))
* **Editor:** a room reached by an in exit can be clicked on the map ([#3337](https://github.com/textadventures/quest/issues/3337)) ([ca72bcd](https://github.com/textadventures/quest/commit/ca72bcdbc7baba057675a4bb1cfe4fbd55752c19))
* **Editor:** a Safari draft save cut off part-way leaves the game file as it was ([#3343](https://github.com/textadventures/quest/issues/3343)) ([e289d2a](https://github.com/textadventures/quest/commit/e289d2a2808ad7a37de1abb6afa84be38bf9de91))
* **Editor:** Add Library and Save As follow-ups from the 6.1 backport review ([#3329](https://github.com/textadventures/quest/issues/3329)) ([c0dfdac](https://github.com/textadventures/quest/commit/c0dfdacdc27815addc2a6639e218c82ebf524893))
* **Editor:** each Preview window keeps its link until it closes, and a Preview needs its token ([#3380](https://github.com/textadventures/quest/issues/3380)) ([84499a9](https://github.com/textadventures/quest/commit/84499a9775fc28cc233fad6ef4329039e2eb129b))
* **Editor:** Make room dark/light summaries show the room ([#3332](https://github.com/textadventures/quest/issues/3332)) ([7be0e3b](https://github.com/textadventures/quest/commit/7be0e3b4dbab2683e5c177142e86b781b37e9a80))
* **Editor:** Save As and Add Library no longer lose or overwrite work ([#3326](https://github.com/textadventures/quest/issues/3326)) ([0086b9f](https://github.com/textadventures/quest/commit/0086b9f87a820b14f02c38967216d0d2a02cc622))
* **Editor:** say the claim page has opened after publishing online ([#3338](https://github.com/textadventures/quest/issues/3338)) ([cb7cef2](https://github.com/textadventures/quest/commit/cb7cef214ded161b725f7c9de8a5490ef27a09bd))
* **Editor:** undoing an edit to an inherited list makes it inherited again ([#3335](https://github.com/textadventures/quest/issues/3335)) ([6aafaa8](https://github.com/textadventures/quest/commit/6aafaa84f675c94d3da7dc5e3a576546943a1579))
* game names win over Math members that Quest 5 didn't have ([#3336](https://github.com/textadventures/quest/issues/3336)) ([292c83d](https://github.com/textadventures/quest/commit/292c83dbba02f0dfbb1608d4a6ee6ee399844ac5))
* **Player:** Core library fixes from the code review (clothes and carry limit, OOPS then AGAIN, {either}, {command:} escaping, scope speed) ([#3342](https://github.com/textadventures/quest/issues/3342)) ([1ed11e7](https://github.com/textadventures/quest/commit/1ed11e777a3f510805b3cd4bfcae0550b5f5c3d6))
* **Player:** don't download the runtime on a Preview or Play page with no handoff token ([#3384](https://github.com/textadventures/quest/issues/3384)) ([8bed945](https://github.com/textadventures/quest/commit/8bed94587fbd14a3b74c79944762199580ed455e))
* **Player:** don't run a game's image handlers again when recording a transcript ([#3376](https://github.com/textadventures/quest/issues/3376)) ([4a47d94](https://github.com/textadventures/quest/commit/4a47d947b8b92a72640a5a596de807695951ee9e))
* **Player:** keep saved games apart for games with the same file name ([#3340](https://github.com/textadventures/quest/issues/3340)) ([7e21774](https://github.com/textadventures/quest/commit/7e21774b60371894e53804a074ddc25116e28712))
* **Player:** let Firefox on Android scroll to the end of the page ([#3318](https://github.com/textadventures/quest/issues/3318)) ([93e9c1b](https://github.com/textadventures/quest/commit/93e9c1b76a69be2d2eb0a5e6359ce901c27fde9b))
* **Player:** locale-independent string functions, $ in templates, duplicate menu options, timers that fall behind ([#3334](https://github.com/textadventures/quest/issues/3334)) ([d77869a](https://github.com/textadventures/quest/commit/d77869afdd25792101dcd2452ce6c21bff633175))
* **Player:** make Asc and Chr handle characters such as emoji ([#3355](https://github.com/textadventures/quest/issues/3355)) ([2dad9fe](https://github.com/textadventures/quest/commit/2dad9fe48225f281f2aa28072da8e8d76260b47f))
* **Player:** make Asc and Chr work above 127 in every locale ([#3347](https://github.com/textadventures/quest/issues/3347)) ([6b1ec15](https://github.com/textadventures/quest/commit/6b1ec1538b46b89657b113eac42ba79ab60655ea))
* **Player:** show a game's load errors as text in the output pane ([#3372](https://github.com/textadventures/quest/issues/3372)) ([48bf3e4](https://github.com/textadventures/quest/commit/48bf3e4000c5480fcda80b31b3cc9b3905b86773))
* **Player:** start the game when a &lt;javascript src&gt; download never finishes ([#3358](https://github.com/textadventures/quest/issues/3358)) ([c40354c](https://github.com/textadventures/quest/commit/c40354c04c1e9bf6d31565066f5b54922c77f028))
* **Player:** start the game when a &lt;javascript src&gt; file is missing ([#3348](https://github.com/textadventures/quest/issues/3348)) ([188913f](https://github.com/textadventures/quest/commit/188913fbf6201b610dd929d3e7c1bad035ccdbdb))
* save numbers and control characters in a form that loads again ([#3324](https://github.com/textadventures/quest/issues/3324)) ([d127210](https://github.com/textadventures/quest/commit/d1272103eff00be3d81d6c0ca287f654d7bce8b4))

## [6.2.0-beta.3](https://github.com/textadventures/quest/compare/v6.2.0-beta.2...v6.2.0-beta.3) (2026-12-04)


### Features

* **Desktop:** play the Preview in a pane beside the properties ([#3291](https://github.com/textadventures/quest/issues/3291)) ([7400c75](https://github.com/textadventures/quest/commit/7400c754850928f13234b0ec3adff035087ad0a5))
* **Editor:** call the game's font "Text font", and let the interface font be the same ([#3306](https://github.com/textadventures/quest/issues/3306)) ([270e1e4](https://github.com/textadventures/quest/commit/270e1e49284d9a06cc5203bfcfb0bf2806f2c339))
* **Editor:** embedded mode for the player, for the Preview pane ([#3280](https://github.com/textadventures/quest/issues/3280)) ([30a0de9](https://github.com/textadventures/quest/commit/30a0de94a49abb86317b3a0af05585be304f1734))
* **Editor:** open the map by default, and say on it whether players see a map ([#3299](https://github.com/textadventures/quest/issues/3299)) ([3293157](https://github.com/textadventures/quest/commit/32931573d7678bd569eaa341ebf94f5c8e33445d))
* **Editor:** play the Preview in a pane beside the properties ([#3287](https://github.com/textadventures/quest/issues/3287)) ([5fb03eb](https://github.com/textadventures/quest/commit/5fb03eb502b5e68372f68f2603b707c9d956cd26))
* **Editor:** Replay to here in the Preview ([#3285](https://github.com/textadventures/quest/issues/3285)) ([656ec71](https://github.com/textadventures/quest/commit/656ec71f3a371b0ed2bff2a4022ad73bcc08d069))
* **Editor:** Restart in the Preview plays the game as it is now ([#3241](https://github.com/textadventures/quest/issues/3241)) ([bc8ad74](https://github.com/textadventures/quest/commit/bc8ad7467e6b661cddbd9f66d502e3d9be5ec38f))
* **Editor:** show the Debugger docked below the editor ([#3301](https://github.com/textadventures/quest/issues/3301)) ([0da2af2](https://github.com/textadventures/quest/commit/0da2af24ccbfe776ac7afeb0f16054de23ba7e0f))
* **Editor:** show whether players see the map as an eye in the map's header ([#3309](https://github.com/textadventures/quest/issues/3309)) ([e0271ce](https://github.com/textadventures/quest/commit/e0271cef18bc6aad13d2ee97ac49feb74f536649))
* **Player:** add a Layout tab to the Debugger ([#3273](https://github.com/textadventures/quest/issues/3273)) ([60335a9](https://github.com/textadventures/quest/commit/60335a94c8a9cb76c26f02a99db945c5201542e3))
* show the Quest Viva version in Settings ([#3310](https://github.com/textadventures/quest/issues/3310)) ([a1ea188](https://github.com/textadventures/quest/commit/a1ea18830c99f888d775825e9cc70aca6e9590d4))


### Bug Fixes

* **Desktop:** only open http, https and mailto links in the OS browser ([#3281](https://github.com/textadventures/quest/issues/3281)) ([df9a057](https://github.com/textadventures/quest/commit/df9a057873a0bd25ee2ad8866d5dd79f648e3ec7))
* **Desktop:** stop a game writing any .bin file through the save slot index ([#3277](https://github.com/textadventures/quest/issues/3277)) ([b7c0e0e](https://github.com/textadventures/quest/commit/b7c0e0eb6efc528938ebe92bc405df810fad2c35))
* **Editor:** ask before an import replaces a local draft with the same gameid ([#3276](https://github.com/textadventures/quest/issues/3276)) ([d1ebb90](https://github.com/textadventures/quest/commit/d1ebb90b376b5f2a085f08b6ee6a52465db9726b))
* **Editor:** don't paste a cut room onto an object inside it ([#3270](https://github.com/textadventures/quest/issues/3270)) ([5a41554](https://github.com/textadventures/quest/commit/5a415542fbf1158cb1cee5006f8bc3c3165a3600))
* **Editor:** make pressed and hovered icon buttons meet contrast in light mode ([#3302](https://github.com/textadventures/quest/issues/3302)) ([e1e2201](https://github.com/textadventures/quest/commit/e1e22015364be215c2adaabbcfe4fa0b117432da))
* **Editor:** make the Preview button's menu chevron 24px wide ([#3297](https://github.com/textadventures/quest/issues/3297)) ([5b4f43a](https://github.com/textadventures/quest/commit/5b4f43af1a712f171db1f9f9fa390283479e60df))
* **Editor:** make the Preview menu button big enough to tap, and keep the toolbar off the save chip at 768px ([#3300](https://github.com/textadventures/quest/issues/3300)) ([fcdd665](https://github.com/textadventures/quest/commit/fcdd665424c5687a69ae98471ca2c7d275c2350d))
* **Editor:** match the Preview pane's title to the map's, and move the Debugger by its margin ([#3294](https://github.com/textadventures/quest/issues/3294)) ([bc0e80b](https://github.com/textadventures/quest/commit/bc0e80b8cffdff74ba62d30a51bec3c4ec51eb38))
* **Editor:** offer "Move to…" on commands, verbs and turn scripts in the tree ([#3304](https://github.com/textadventures/quest/issues/3304)) ([7c0e27c](https://github.com/textadventures/quest/commit/7c0e27ca9457b752bc84d7cd1d440ded51b92155))
* **Editor:** save an Undo or Redo made after an autosave ([#3279](https://github.com/textadventures/quest/issues/3279)) ([6634158](https://github.com/textadventures/quest/commit/6634158aa2d4e34acec91f24024f98419875772e))
* **Editor:** show the pressed and hovered icon button fill in dark mode ([#3305](https://github.com/textadventures/quest/issues/3305)) ([30949aa](https://github.com/textadventures/quest/commit/30949aa7efaefa8fddcc423de3c74a41fa4b9c8b))
* **Editor:** stop the editor hanging on a script with [#0](https://github.com/textadventures/quest/issues/0) in a parameter ([#3272](https://github.com/textadventures/quest/issues/3272)) ([2a555c1](https://github.com/textadventures/quest/commit/2a555c194f1407ab19ea1aea9b5249d86f08eb4f))
* **Player:** a null in a typed list or dictionary no longer breaks the save ([#3284](https://github.com/textadventures/quest/issues/3284)) ([5911978](https://github.com/textadventures/quest/commit/591197868e0709e9239db6997f51cb9223fff049))
* **Player:** a recursive function no longer reads the inner call's variables ([#3274](https://github.com/textadventures/quest/issues/3274)) ([7710d9d](https://github.com/textadventures/quest/commit/7710d9d5bfcd36d0cfb6681d8c9c41794a15c027))
* **Player:** a round trip back to the same room no longer reruns its entry scripts ([#3288](https://github.com/textadventures/quest/issues/3288)) ([a1f9486](https://github.com/textadventures/quest/commit/a1f9486e0082fbc1445da38a861d1c3b2888470d))
* **Player:** don't warn about leaving the page from an embedded player ([#3298](https://github.com/textadventures/quest/issues/3298)) ([999f37e](https://github.com/textadventures/quest/commit/999f37e976f2c175e601b0cfe2c2657b6d3927b1))
* **Player:** draw every button in a pane like the compass's ([#3303](https://github.com/textadventures/quest/issues/3303)) ([b511cfd](https://github.com/textadventures/quest/commit/b511cfd88181db1753bf510b9ddca5e8159d0580))
* **Player:** draw the pane buttons in the pane theme's colours ([#3307](https://github.com/textadventures/quest/issues/3307)) ([b6a0921](https://github.com/textadventures/quest/commit/b6a092136c952303bb9cad8bb25d257ad1013948))
* **Player:** keep a null in a list or dictionary through save and load ([#3275](https://github.com/textadventures/quest/issues/3275)) ([dcfde82](https://github.com/textadventures/quest/commit/dcfde82fcf15c7b6fd38ce1d19b20fe8710e8840))
* **Player:** load a ?url= game's pictures from beside it, and give an embedded one no Debug button ([#3295](https://github.com/textadventures/quest/issues/3295)) ([afa6163](https://github.com/textadventures/quest/commit/afa6163eacb731a37ce01379855036dc7fa4fe72))
* **Player:** moving the player in a room's entry script no longer breaks the room-entry scripts ([#3271](https://github.com/textadventures/quest/issues/3271)) ([db977a8](https://github.com/textadventures/quest/commit/db977a8524c7d9ec68e5f34ae8f149289d6c62d1))
* **Player:** only refuse a null in an object list at add time from ASL 620 ([#3289](https://github.com/textadventures/quest/issues/3289)) ([b0364ff](https://github.com/textadventures/quest/commit/b0364ffd83504f330b5d072ee5163c59ed03690b))
* **Player:** only say "Game saved." once a typed save has been made ([#3278](https://github.com/textadventures/quest/issues/3278)) ([67deb27](https://github.com/textadventures/quest/commit/67deb2792188834a8387917c04d07fa44e2de8cf))
* **Player:** say the game could not be saved when a save fails for a reason other than storage ([#3290](https://github.com/textadventures/quest/issues/3290)) ([4cf39cf](https://github.com/textadventures/quest/commit/4cf39cf517a8da1083905a071cbd58d16c398235))
* **Player:** stop ending the game after 20 script errors ([#3254](https://github.com/textadventures/quest/issues/3254)) ([af5e1b4](https://github.com/textadventures/quest/commit/af5e1b4baf38f06dd79142bbb66827ebe3cc3101))
* show opened transcripts in a sandboxed iframe ([#3283](https://github.com/textadventures/quest/issues/3283)) ([c95f5f3](https://github.com/textadventures/quest/commit/c95f5f3c00854dee73f805a0b090304594edc66f))

## [6.2.0-beta.2](https://github.com/textadventures/quest/compare/v6.2.0-beta.1...v6.2.0-beta.2) (2026-12-03)


### Features

* add qv preview --host, to play a game on a phone on the same network ([#3187](https://github.com/textadventures/quest/issues/3187)) ([11d5938](https://github.com/textadventures/quest/commit/11d59386c9b971a2128ec8ab33e12cf367c8ff18))
* **Editor:** say where a script error happened in Preview, with a link to it ([#3190](https://github.com/textadventures/quest/issues/3190)) ([caebe42](https://github.com/textadventures/quest/commit/caebe4260a3ddb2a55cc4a77d86228fedd62b763))
* pan the map with two fingers on a touchpad ([#3184](https://github.com/textadventures/quest/issues/3184)) ([a274088](https://github.com/textadventures/quest/commit/a274088ff27f3ed66ff3e8d365fa71746cf0744f))
* **Player:** list recent script errors in the Debugger ([#3191](https://github.com/textadventures/quest/issues/3191)) ([525fc6a](https://github.com/textadventures/quest/commit/525fc6ace59754c11dce3ffd33cb7af7067ec3b4))
* **Player:** tint pane headings and let games choose their colours ([#3186](https://github.com/textadventures/quest/issues/3186)) ([5f3d0c7](https://github.com/textadventures/quest/commit/5f3d0c790608bbb36f8245ac75ed40774ab87e63))


### Bug Fixes

* **Editor:** draw the map once when it opens, not again a moment later ([#3181](https://github.com/textadventures/quest/issues/3181)) ([d8523dc](https://github.com/textadventures/quest/commit/d8523dc523d9aaff75fda48f0ee1838d98ad1518))
* **Editor:** put in/out rooms inside or around the room on the map, and speed up pinch zoom ([#3177](https://github.com/textadventures/quest/issues/3177)) ([1bac1a1](https://github.com/textadventures/quest/commit/1bac1a1697cb3bec8a94af24ade9263ffcf2421c))
* **Editor:** stop the Room Descriptions tab making the whole page scroll ([#3176](https://github.com/textadventures/quest/issues/3176)) ([4a4b273](https://github.com/textadventures/quest/commit/4a4b2738630885590111c8c50df98d367931684a))
* **Player:** hide "More below" once the page can't scroll any further ([#3206](https://github.com/textadventures/quest/issues/3206)) ([f62a58a](https://github.com/textadventures/quest/commit/f62a58a0f10edb2fc2e1ddbcd6d02f0348b6b06e))
* **Player:** keep the other names when ALL is part-way through a list ([#3193](https://github.com/textadventures/quest/issues/3193)) ([be3fcbf](https://github.com/textadventures/quest/commit/be3fcbfcdc2eac24f9d937d675dd2282ecb687e2))
* **Player:** let a game change a command's pattern during play, from ASL 620 ([#3188](https://github.com/textadventures/quest/issues/3188)) ([8fd9347](https://github.com/textadventures/quest/commit/8fd9347b87df156c9554e0ac19f38004aa16c889))

## [6.2.0-beta.1](https://github.com/textadventures/quest/compare/v6.1.0...v6.2.0-beta.1) (2026-12-02)


### Features

* **Editor:** a map of the game's rooms beside the properties ([#3137](https://github.com/textadventures/quest/issues/3137)) ([d8aaad2](https://github.com/textadventures/quest/commit/d8aaad2d43038411c6601bfd25f4fecfc1f121cf))
* **Editor:** add Before command scripts, so objects, rooms and the player can step in on any command ([#3100](https://github.com/textadventures/quest/issues/3100)) ([db055dd](https://github.com/textadventures/quest/commit/db055ddc420c499e49549f3e4ae064f9106639e6))
* **Editor:** add CancelTurnTimeout and CancelTimeout, and let a named timeout be re-armed ([#3070](https://github.com/textadventures/quest/issues/3070)) ([707dc8e](https://github.com/textadventures/quest/commit/707dc8e7a34ae5d0b4bee6b6b5ed9eda74f81faf))
* **Editor:** add Prevent player leaving and Allow player to leave script blocks ([#3069](https://github.com/textadventures/quest/issues/3069)) ([d814d38](https://github.com/textadventures/quest/commit/d814d38ef88438b7d57f5803c2b64cca99813f73))
* **Editor:** add rooms and exits on the map ([#3145](https://github.com/textadventures/quest/issues/3145)) ([6588456](https://github.com/textadventures/quest/commit/6588456f65fc795f5b999e66839900e61f22141d))
* **Editor:** add the text processor toolbar to a verb's "Print a message" box ([#3114](https://github.com/textadventures/quest/issues/3114)) ([667df8f](https://github.com/textadventures/quest/commit/667df8fc5e151ee5650826b1030e8c004f51d61d))
* **Editor:** blank line buttons in the room description's list of lines, and a Room Descriptions preview ([#3129](https://github.com/textadventures/quest/issues/3129)) ([39123ef](https://github.com/textadventures/quest/commit/39123ef3c549c58368ff5a9d54835faf36854cfd))
* **Editor:** create a new library from the Add Library dialog ([#3067](https://github.com/textadventures/quest/issues/3067)) ([4a80629](https://github.com/textadventures/quest/commit/4a80629f278f5e06f8b8883a96a898309e452fe7))
* **Editor:** create an exit to a new room from the Exits tab ([#3143](https://github.com/textadventures/quest/issues/3143)) ([826a056](https://github.com/textadventures/quest/commit/826a05626c1d64b3b22d6c72dec30ff3b7e8262b))
* **Editor:** drag to order the panes and the lines of the room description ([#3013](https://github.com/textadventures/quest/issues/3013)) ([4990c01](https://github.com/textadventures/quest/commit/4990c01b49056141434329cecd3133bb1a26a21c))
* **Editor:** draw the editor's map with the player's SVG renderer ([#3136](https://github.com/textadventures/quest/issues/3136)) ([3180e79](https://github.com/textadventures/quest/commit/3180e79880b2cc8008c3e56c60836caccfcba82e))
* **Editor:** keep an exit and its return exit in step, and show where they disagree ([#3139](https://github.com/textadventures/quest/issues/3139)) ([f997e79](https://github.com/textadventures/quest/commit/f997e79f201401262a37b761fa258d5a414ee142))
* **Editor:** lay out the Create tab like Squiffy's start page, with a New game dialog ([#3116](https://github.com/textadventures/quest/issues/3116)) ([4923b75](https://github.com/textadventures/quest/commit/4923b75cc66208f7472f53580baa8aa7c4b21c8c))
* **Editor:** let the map dock above the tabs as well as beside them ([#3168](https://github.com/textadventures/quest/issues/3168)) ([01a5a36](https://github.com/textadventures/quest/commit/01a5a369180629d8e59ef483d5d335c69166969a))
* **Editor:** make do print a message verb, and show a verb's attribute name ([#3065](https://github.com/textadventures/quest/issues/3065)) ([58d5a0d](https://github.com/textadventures/quest/commit/58d5a0de4ee44092364af58f6f88b705fdf4815b))
* **Editor:** point new gamebooks to Squiffy ([#3117](https://github.com/textadventures/quest/issues/3117)) ([174aec2](https://github.com/textadventures/quest/commit/174aec2e4fcc9b2d75528e5a6304f776a3060c95))
* **Editor:** room and exit data and a TypeScript layout for the editor's map ([#3131](https://github.com/textadventures/quest/issues/3131)) ([e20e980](https://github.com/textadventures/quest/commit/e20e980f8a53cded78fb1a99dca7da8b2b4e5081))
* **Editor:** show what's in each room on the map ([#3171](https://github.com/textadventures/quest/issues/3171)) ([191eca1](https://github.com/textadventures/quest/commit/191eca12fb89fe5fcb8291fb01dc4ed1fd5b8f25))
* **Editor:** show where rooms are on the map, for drawing on it ([#3166](https://github.com/textadventures/quest/issues/3166)) ([91600d2](https://github.com/textadventures/quest/commit/91600d2d19d6b4a920bec3eed81656384a38d5f1))
* **Editor:** start a character's conversation from a page set on the Setup tab ([#3071](https://github.com/textadventures/quest/issues/3071)) ([0ffe62c](https://github.com/textadventures/quest/commit/0ffe62c8bf89282b5fd451cd0ba9a722316eeb95))
* **Editor:** the code editor's Find and Replace and Go to line, from editor-search ([#3144](https://github.com/textadventures/quest/issues/3144)) ([aac4d67](https://github.com/textadventures/quest/commit/aac4d6726105a5e1a3094b289e956d74ce3d1a63))
* **Player:** let a game refuse saves from the Save button as well as the save command ([#3165](https://github.com/textadventures/quest/issues/3165)) ([1acc7c6](https://github.com/textadventures/quest/commit/1acc7c6a2bf49ab0e55436c7fd84cb80f60ac201))
* **Player:** let map lines and grid lines be removed by ID ([#3163](https://github.com/textadventures/quest/issues/3163)) ([e0f2f0f](https://github.com/textadventures/quest/commit/e0f2f0f3e84855fee27ea226412d6d40e6801b73))
* **Player:** play games with a game controller ([#3167](https://github.com/textadventures/quest/issues/3167)) ([e5ddd22](https://github.com/textadventures/quest/commit/e5ddd22f4a966cb984c3ed1a60870d48e5863696))
* **Player:** qv play saves games, keeps transcripts and clears the screen ([#3161](https://github.com/textadventures/quest/issues/3161)) ([b51facc](https://github.com/textadventures/quest/commit/b51facc648d85523abf1f335c772a671dfd16db4))
* **Player:** show pictures in qv as [Picture: ...] markers, using alt text when there is some ([#3164](https://github.com/textadventures/quest/issues/3164)) ([89f7f98](https://github.com/textadventures/quest/commit/89f7f984956af570761e71cf6de3a016b655264a))
* **Player:** show pinned status attributes in the location bar in every layout ([#3169](https://github.com/textadventures/quest/issues/3169)) ([e7c75ac](https://github.com/textadventures/quest/commit/e7c75ac657669578a7c9f224bb7cb87dad1cae4f))
* **Player:** show the command pane's commands beside the exits on a phone ([#3132](https://github.com/textadventures/quest/issues/3132)) ([9ddcf1b](https://github.com/textadventures/quest/commit/9ddcf1b9d15372bf73504d2c2a2abc5711f8666a))


### Bug Fixes

* **Editor:** accept the &lt;key&gt;/&lt;value&gt; item shape in scriptdictionary XML ([#3077](https://github.com/textadventures/quest/issues/3077)) ([8cefe65](https://github.com/textadventures/quest/commit/8cefe65ad9b70821c6704672828ee7964bd7d90c))
* **Editor:** give game.feature_beforecommand a default, so Add script works again ([#3113](https://github.com/textadventures/quest/issues/3113)) ([3146bc2](https://github.com/textadventures/quest/commit/3146bc2e96bfb2f16c71a2910e902d3dff38d0fe))
* **Editor:** put the map in the Interface tab's pane list, and tidy the Map section ([#3122](https://github.com/textadventures/quest/issues/3122)) ([26fff3a](https://github.com/textadventures/quest/commit/26fff3acc18b4b8afb5347766858a09267989fcc))
* **Editor:** show a library tab's own helpurl link ([#3074](https://github.com/textadventures/quest/issues/3074)) ([4b17439](https://github.com/textadventures/quest/commit/4b1743989481d7663e46537a325b670b696a3297))
* **Player:** conjugate French verbs to agree with their subject ([#3064](https://github.com/textadventures/quest/issues/3064)) ([29199aa](https://github.com/textadventures/quest/commit/29199aae9ee7e2dd4b8bb542408801c58b739d11))
* **Player:** evaluate an operator's null operand once, by upgrading NCalc to 7.6 ([#3080](https://github.com/textadventures/quest/issues/3080)) ([b206463](https://github.com/textadventures/quest/commit/b20646322f9b08be96097da5096c330b8af124a6))
* **Player:** hyphenate ToWords compound tens, say "one thousand", and keep the sign out of range ([#3075](https://github.com/textadventures/quest/issues/3075)) ([8fb3a9d](https://github.com/textadventures/quest/commit/8fb3a9d75e6807a8f23ddc8598f891fa03bd0120))
* **Player:** keep map drawings when loading a saved game, and on the custom layer while it's shown ([#3159](https://github.com/textadventures/quest/issues/3159)) ([ccf7f13](https://github.com/textadventures/quest/commit/ccf7f13b6c4426ad876a573ac37338d5252702a8))
* **Player:** make ShowMenu() and Ask() follow the game's menu options, from ASL 620 ([#3079](https://github.com/textadventures/quest/issues/3079)) ([0e775bf](https://github.com/textadventures/quest/commit/0e775bf782a779be992d95522a9e950bd0e0c541))


### Performance Improvements

* **Player:** parse scripts the first time they run instead of while the game loads ([#3148](https://github.com/textadventures/quest/issues/3148)) ([b5ae17c](https://github.com/textadventures/quest/commit/b5ae17caad40b6ca50df6d3746db6ed70e03618f))


### Documentation

* move the plugin and the release docs on to 6.1 being stable ([#2973](https://github.com/textadventures/quest/issues/2973)) ([42c6223](https://github.com/textadventures/quest/commit/42c6223534f91e6ef3a5e0669d3bbeb2171bf0c6))

## [6.1.2](https://github.com/textadventures/quest/compare/v6.1.1...v6.1.2) (2026-12-01)


### Features

* **Desktop:** add a setting to run under X11 instead of Wayland ([#3099](https://github.com/textadventures/quest/issues/3099)) ([0188f63](https://github.com/textadventures/quest/commit/0188f6310b80638d9ea8e38c8fa6194e177b1859))
* **Desktop:** add a setting to turn off hardware acceleration ([#3066](https://github.com/textadventures/quest/issues/3066)) ([9af176b](https://github.com/textadventures/quest/commit/9af176bd04161cc8bfd47a21d1f0f6149ad4502f))
* **Player:** pane items expand in place to show their verbs as buttons ([#3106](https://github.com/textadventures/quest/issues/3106)) ([4086d3d](https://github.com/textadventures/quest/commit/4086d3d4bc2211e4a0de71701805959fab576bd5))
* **Player:** show a "More below" button while a turn carries on below the fold ([#3107](https://github.com/textadventures/quest/issues/3107)) ([a34e694](https://github.com/textadventures/quest/commit/a34e6942335150be4f3418925c7c2b8effafa531))


### Bug Fixes

* **Desktop:** open a .quest from the OS in a player window without leaving the editor ([#3104](https://github.com/textadventures/quest/issues/3104)) ([3a2e8a9](https://github.com/textadventures/quest/commit/3a2e8a9dfe719796a24801d5f5b59fc9836e30c3))
* **Editor:** let a walkthrough answer a wait or menu already on screen ([#3049](https://github.com/textadventures/quest/issues/3049)) ([7c4a966](https://github.com/textadventures/quest/commit/7c4a966034b7d97c1b5156c3963d16075bb97b9c))
* **Editor:** let Enter add a new line in a verb's "Print a message" box, shown in the game ([#3110](https://github.com/textadventures/quest/issues/3110)) ([403ee2c](https://github.com/textadventures/quest/commit/403ee2c129b912500089758e071582037a754db7))
* end transcripts with "End of transcript.", and say when qv can't save or keep one ([#3120](https://github.com/textadventures/quest/issues/3120)) ([8642f7a](https://github.com/textadventures/quest/commit/8642f7a119e8ebe7690745d53ca3b98680a59e09))
* keep play-beta.questviva.com out of search results ([#3055](https://github.com/textadventures/quest/issues/3055)) ([aab559c](https://github.com/textadventures/quest/commit/aab559c6c21ccc663be00a5e9b4ec88a8b384331))
* **Player:** answer an inline menu or question by typing an option's text ([#3051](https://github.com/textadventures/quest/issues/3051)) ([18f17ed](https://github.com/textadventures/quest/commit/18f17ed9b2ef5061e0544561e96557e1c65647ec))
* **Player:** keep "More below" hidden after reading to the end and scrolling back up ([#3111](https://github.com/textadventures/quest/issues/3111)) ([626de1a](https://github.com/textadventures/quest/commit/626de1ab068ed04031642ca7f6c04c32a83cd0cb))
* **Player:** keep OutputTextNoBr text on one line in qv ([#3047](https://github.com/textadventures/quest/issues/3047)) ([df48bc6](https://github.com/textadventures/quest/commit/df48bc6708b87e931bb8be0c35138c11c9bf1d1e))
* **Player:** keep space under a gamebook page's options in the v2 player ([#3038](https://github.com/textadventures/quest/issues/3038)) ([e1d3703](https://github.com/textadventures/quest/commit/e1d3703670978ce7553866437de48642214a1bc6))
* **Player:** only prefer a room command over a global one when they match equally strongly ([#3072](https://github.com/textadventures/quest/issues/3072)) ([3983949](https://github.com/textadventures/quest/commit/3983949b9ff3df3b4b6c87edc9f1916822467e32))
* restart the game when RESTART is confirmed in qv ([#3048](https://github.com/textadventures/quest/issues/3048)) ([1d0bf74](https://github.com/textadventures/quest/commit/1d0bf7494fa040ba79c8241f946d9ed40779feb4))

## [6.1.1](https://github.com/textadventures/quest/compare/v6.1.0...v6.1.1) (2026-11-29)


### Features

* **Desktop:** build the Microsoft Store package for arm64 as well as x64 ([#2977](https://github.com/textadventures/quest/issues/2977)) ([289c277](https://github.com/textadventures/quest/commit/289c277e6166e7bf739f39ef743389bb205014ae))
* **Desktop:** remember window size and maximized state, and allow opening on Create ([#3029](https://github.com/textadventures/quest/issues/3029)) ([be0c230](https://github.com/textadventures/quest/commit/be0c2303794d7aba4d1c46de7882ea07fc7d49a9))


### Bug Fixes

* **Desktop:** keep a missing Recently Played card until Remove finishes ([#3015](https://github.com/textadventures/quest/issues/3015)) ([81335ac](https://github.com/textadventures/quest/commit/81335acde29134fce81eb38c58782087cf4341ba))
* **Editor:** save the new order after Move up/down in the tree ([#3028](https://github.com/textadventures/quest/issues/3028)) ([0bd67e8](https://github.com/textadventures/quest/commit/0bd67e844b0b576b0cfb85d591621e91b3f207a2))
* **Player:** don't scroll for an event that prints nothing ([#2993](https://github.com/textadventures/quest/issues/2993)) ([7d855a9](https://github.com/textadventures/quest/commit/7d855a918a0625f8886b45e52b4aaf51e09a1171))
* **Player:** give each object its own copy of a =&gt; script ([#3020](https://github.com/textadventures/quest/issues/3020)) ([ee69cf4](https://github.com/textadventures/quest/commit/ee69cf4ce15416387370b10fb7a5b4364378df9f))
* **Player:** keep "Game saved." out of the saved transcript on both save paths ([#3032](https://github.com/textadventures/quest/issues/3032)) ([a5a95c5](https://github.com/textadventures/quest/commit/a5a95c56ac1fc13a225baf77f32612b3f32b36b5))
* **Player:** keep the splash screen's own look while the game starts ([#2998](https://github.com/textadventures/quest/issues/2998)) ([813ba45](https://github.com/textadventures/quest/commit/813ba454af1820c96796ac6fdd1eda9f1498b7cd))
* **Player:** make pane rows shorter with a mouse ([#3010](https://github.com/textadventures/quest/issues/3010)) ([16db35e](https://github.com/textadventures/quest/commit/16db35ec1af24751e81a2558f4bd57b0f619f5f4))
* **Player:** print "Game saved." in order when a game asks for a save ([#2999](https://github.com/textadventures/quest/issues/2999)) ([501201f](https://github.com/textadventures/quest/commit/501201f1c8bd5f6f67d29e68fe727af7d2e24594))
* **Player:** scroll to a ShowMenu response ([#2989](https://github.com/textadventures/quest/issues/2989)) ([a4b262c](https://github.com/textadventures/quest/commit/a4b262cacdb653a0f0a5b5d374241739a2ecfc0f))
* **Player:** work out 2+3*4 in Quest 4 games ([#3019](https://github.com/textadventures/quest/issues/3019)) ([c798a37](https://github.com/textadventures/quest/commit/c798a373436f696178b095a491ddc761b7bc6c8b))

## [6.1.0](https://github.com/textadventures/quest/compare/v6.1.0-beta.4...v6.1.0) (2026-11-27)

The first stable release of Quest Viva 6.1, with everything from the 6.1 betas: a new player interface with light and dark mode, new themes, your own fonts and stylesheet, Check game, a better script editor, bug reports you can replay, publishing straight to textadventures.co.uk, and `qv`, a command-line tool for authors. See [What's new in Quest Viva 6.1](https://questviva.com/whats-new/#quest-viva-61) for the full story, and the [changelog](https://github.com/textadventures/quest/blob/main/CHANGELOG.md) for every change in the 6.1.0 betas.

Changes since 6.1.0-beta.4:


### Features

* **Editor:** tell play-beta users how to move a draft to the stable site ([#2970](https://github.com/textadventures/quest/issues/2970)) ([e01ebc5](https://github.com/textadventures/quest/commit/e01ebc587bc7e36f9d9c3157eebbd2453e264d00))


### Bug Fixes

* **Player:** show games saved for 6.1 in the Play tab ([#2968](https://github.com/textadventures/quest/issues/2968)) ([292307e](https://github.com/textadventures/quest/commit/292307ed433fdfcaad8f12a329f7a6b9044b9393))


## [6.1.0-beta.4](https://github.com/textadventures/quest/compare/v6.1.0-beta.3...v6.1.0-beta.4) (2026-11-26)


### Features

* **Editor:** add a font to the game from your own font files ([#2943](https://github.com/textadventures/quest/issues/2943)) ([9827873](https://github.com/textadventures/quest/commit/98278738636d5162fd9cd058695a140696d124fd))
* **Editor:** give the game's stylesheet a page of its own in the tree ([#2944](https://github.com/textadventures/quest/issues/2944)) ([faa72db](https://github.com/textadventures/quest/commit/faa72db5b6665316a879e42b1feb7f4eed4e28d2))
* **Editor:** make the backup reminder a sidebar card that waits for real work ([#2960](https://github.com/textadventures/quest/issues/2960)) ([05b94aa](https://github.com/textadventures/quest/commit/05b94aaafa67337a8ad529094060317c86f27a5e))


### Bug Fixes

* deploy stable releases to play-beta.questviva.com until the next beta ([#2958](https://github.com/textadventures/quest/issues/2958)) ([b56c70f](https://github.com/textadventures/quest/commit/b56c70fad7102a3273b34abfccbb7bf0c04dfc22))
* **Editor:** ignore commented-out code when offering the classic interface ([#2947](https://github.com/textadventures/quest/issues/2947)) ([bb37614](https://github.com/textadventures/quest/commit/bb37614f6b02f17f1b89672346cb5faa3d37a17e))
* **Editor:** make the editor's tree work from the keyboard and screen readers ([#2964](https://github.com/textadventures/quest/issues/2964)) ([a128a57](https://github.com/textadventures/quest/commit/a128a57f014b3e18afac3d5fa5cfa8a4fabfe75d))
* **Editor:** name the code editors and script fields, and enlarge small buttons ([#2963](https://github.com/textadventures/quest/issues/2963)) ([9baffb8](https://github.com/textadventures/quest/commit/9baffb8d622990bca0ae74c8a207b5cd644ddfec))
* **Editor:** raise text colour contrast to WCAG AA ([#2961](https://github.com/textadventures/quest/issues/2961)) ([44ad236](https://github.com/textadventures/quest/commit/44ad236f0923479b2fb1e12c035910627064427a))
* **Editor:** stop saving slowing down quadratically with the number of objects ([#2959](https://github.com/textadventures/quest/issues/2959)) ([b588ba6](https://github.com/textadventures/quest/commit/b588ba6811889643c89f776ff4b53938e0404eba))

## [6.1.0-beta.3](https://github.com/textadventures/quest/compare/v6.1.0-beta.2...v6.1.0-beta.3) (2026-11-23)


### Features

* **Desktop:** prepare the desktop app for Flathub ([#2941](https://github.com/textadventures/quest/issues/2941)) ([eba30ac](https://github.com/textadventures/quest/commit/eba30ac8583f99ebbc88d491a7bc2a9fa110cf4b))
* **Editor:** publish a game to textadventures.co.uk from the Publish dialog ([#2942](https://github.com/textadventures/quest/issues/2942)) ([c642e57](https://github.com/textadventures/quest/commit/c642e579bdcec0b5c78c59cdab75a03f50fde266))


### Bug Fixes

* **Editor:** Appearance preview follows the command bar and verb menu settings ([#2939](https://github.com/textadventures/quest/issues/2939)) ([16bd898](https://github.com/textadventures/quest/commit/16bd898227aa14f04dab85b58b99d1356c3a5559))
* qv preview could miss a reload sent as a page connected ([#2938](https://github.com/textadventures/quest/issues/2938)) ([bbf7226](https://github.com/textadventures/quest/commit/bbf7226de8a8898a5542619f40eadfaf5d2ef7e8))

## [6.1.0-beta.2](https://github.com/textadventures/quest/compare/v6.1.0-beta.1...v6.1.0-beta.2) (2026-11-23)


### Features

* a Claude Code plugin for writing Quest Viva games ([#2919](https://github.com/textadventures/quest/issues/2919)) ([f68a24b](https://github.com/textadventures/quest/commit/f68a24b1373a3b20265f22231a3ae4cac80b9db3))
* **Editor:** an interface font size, a classic-interface note on themes, and an example stylesheet ([#2904](https://github.com/textadventures/quest/issues/2904)) ([1c9c3c7](https://github.com/textadventures/quest/commit/1c9c3c7b8c6052e4ded17d168968f38c61bf2c0b))
* **Editor:** copy fonts into the game, and pick them on the Appearance tab ([#2930](https://github.com/textadventures/quest/issues/2930)) ([c4a80fd](https://github.com/textadventures/quest/commit/c4a80fdf827c50946493cfe6de52abe834ea792e))
* **Editor:** follow changes made to the open game outside the editor ([#2924](https://github.com/textadventures/quest/issues/2924)) ([2281ffc](https://github.com/textadventures/quest/commit/2281ffcb16cae82c601c45c0de5bb6fc7227120c))
* **Editor:** put File first in the toolbar, and open its menus from the left ([#2896](https://github.com/textadventures/quest/issues/2896)) ([205753c](https://github.com/textadventures/quest/commit/205753c412146e7deb02c1fda2bccfd3e584380f))
* **Player:** a toolbar button for the transcript viewer ([#2929](https://github.com/textadventures/quest/issues/2929)) ([11a26ea](https://github.com/textadventures/quest/commit/11a26ea531b4094c026781cac54c9aa8b5ed4699))
* **Player:** QuestUI events for the inventory, objects, exits and status lists ([#2933](https://github.com/textadventures/quest/issues/2933)) ([78a46c1](https://github.com/textadventures/quest/commit/78a46c191e715e512e982ce8326f5112050da851))
* **Player:** ToInt accepts a double, truncating it like cast ([#2931](https://github.com/textadventures/quest/issues/2931)) ([a2fa47b](https://github.com/textadventures/quest/commit/a2fa47bd32e7a9a7083d4d4f56471019ac613b3e))


### Bug Fixes

* **Editor:** don't save over a change made to the game file outside the editor ([#2923](https://github.com/textadventures/quest/issues/2923)) ([82f7c7d](https://github.com/textadventures/quest/commit/82f7c7d9b4823cf023647402db4c94756388cf54))
* **Editor:** don't share a function call's callback script with its copy ([#2926](https://github.com/textadventures/quest/issues/2926)) ([997da7e](https://github.com/textadventures/quest/commit/997da7e74c3fdcd2d6aea23ee9440ceb216a2ced))
* **Editor:** inset and unclip the language dropdown on the Create new game form ([#2934](https://github.com/textadventures/quest/issues/2934)) ([63db4a2](https://github.com/textadventures/quest/commit/63db4a240b6d60754b08c258b188828b5b731c6e))
* **Editor:** read a gamebook walkthrough's steps as a list ([#2921](https://github.com/textadventures/quest/issues/2921)) ([5cfb785](https://github.com/textadventures/quest/commit/5cfb7852c4531e8ab875c524de1c6bd29164370e))
* **Editor:** remove the dead SecondaryScopeReachableForRoom hook ([#2932](https://github.com/textadventures/quest/issues/2932)) ([25c1e31](https://github.com/textadventures/quest/commit/25c1e31f8a999076fa67ac73b123092e2307cdae))
* **Editor:** say so when the browser blocks storage, instead of failing with the browser's error ([#2936](https://github.com/textadventures/quest/issues/2936)) ([13734cb](https://github.com/textadventures/quest/commit/13734cbf27475d1d6122691f2bb7d1e93bd69924))
* **Editor:** the error page shows what went wrong, and saves the open game ([#2927](https://github.com/textadventures/quest/issues/2927)) ([4847c04](https://github.com/textadventures/quest/commit/4847c04f51eecdebc03c28136a2cc91173014dbb))
* **Player:** keep focus in an open verb menu when the game refocuses the command box ([#2899](https://github.com/textadventures/quest/issues/2899)) ([1032312](https://github.com/textadventures/quest/commit/1032312478baca623f9c575e2f196069420e8bda))
* **Player:** let a game picked in the browser bring its library files ([#2901](https://github.com/textadventures/quest/issues/2901)) ([4c6531c](https://github.com/textadventures/quest/commit/4c6531c9039437e0680fbb9f0fd4d6c97b294d80))
* **Player:** offer the beta desktop app from play-beta.questviva.com ([#2886](https://github.com/textadventures/quest/issues/2886)) ([77253fd](https://github.com/textadventures/quest/commit/77253fd2f75b66d21c23d4c6eb13ff3d05247363))
* **Player:** stop listing objects whose in-room description is already shown ([#2920](https://github.com/textadventures/quest/issues/2920)) ([833307e](https://github.com/textadventures/quest/commit/833307ebbf7039eedf76bd2d90d6c0ca6001d027))

## [6.1.0-beta.1](https://github.com/textadventures/quest/compare/v6.0.0...v6.1.0-beta.1) (2026-11-15)


### ⚠ BREAKING CHANGES

* remove WebPlayer, the self-hosted Docker server player; its 6.0.x images are still published ([#2458](https://github.com/textadventures/quest/issues/2458))

### Features

* a quieter default look for v2, with accent colour, interface font and map position options ([#2658](https://github.com/textadventures/quest/issues/2658)) ([78a7cf3](https://github.com/textadventures/quest/commit/78a7cf3859b47d4816f57ae2a22fc90236284f25))
* add HeadlessSession to PlayerCore ([#2689](https://github.com/textadventures/quest/issues/2689)) ([fbb1f0f](https://github.com/textadventures/quest/commit/fbb1f0fcc0e88e149bc18207d1556ceeba13128d))
* add link-preview meta tags to the site and exported games ([#2541](https://github.com/textadventures/quest/issues/2541)) ([94f2338](https://github.com/textadventures/quest/commit/94f2338ce5cc22896c876f86decd9fb3d1779336))
* add qv check, to find problems in a game without playing it ([#2705](https://github.com/textadventures/quest/issues/2705)) ([3c998b5](https://github.com/textadventures/quest/commit/3c998b56b965fee68e4a0c2ba4ad38a37567ecd6))
* add qv mcp, an MCP server whose tools play games ([#2692](https://github.com/textadventures/quest/issues/2692)) ([8e259b6](https://github.com/textadventures/quest/commit/8e259b6b4ee3364cd6e75f2f0b533ba976e3956f))
* add qv preview, to play a game in the browser from its folder ([#2715](https://github.com/textadventures/quest/issues/2715)) ([bcb4950](https://github.com/textadventures/quest/commit/bcb49503e635642a1735a2207ae7efafbccc1b9a))
* add qv publish --format html and zip, sharing the Editor's export code ([#2716](https://github.com/textadventures/quest/issues/2716)) ([3051152](https://github.com/textadventures/quest/commit/3051152b2a5de2a1a4f9fbdbfed1be01d146b823))
* add qv publish, to make a .quest package of a game ([#2713](https://github.com/textadventures/quest/issues/2713)) ([c12def8](https://github.com/textadventures/quest/commit/c12def8a8912044d999641c28d10ccf9a0114a7e))
* add qv serve, a JSON-lines protocol for driving games ([#2691](https://github.com/textadventures/quest/issues/2691)) ([e507401](https://github.com/textadventures/quest/commit/e50740142999d11331a38a4c8e4b10118254286e))
* add qv walkthrough, to run a game's built-in walkthroughs ([#2704](https://github.com/textadventures/quest/issues/2704)) ([ab3dda7](https://github.com/textadventures/quest/commit/ab3dda7c3b50228886362a08bdca9e47b0be7ba8))
* add the qv command-line tool, with qv play ([#2690](https://github.com/textadventures/quest/issues/2690)) ([e83180c](https://github.com/textadventures/quest/commit/e83180c19937b0878306f5eabee09e2baa0b80d5))
* **Desktop:** package stable releases for the Microsoft Store ([#2878](https://github.com/textadventures/quest/issues/2878)) ([acd0493](https://github.com/textadventures/quest/commit/acd04938f835a13601b3338a3618419a0d2b7663))
* **Editor:** "default" for Quest Viva's own look, Standard theme, retire Retro ([#2741](https://github.com/textadventures/quest/issues/2741)) ([f33af46](https://github.com/textadventures/quest/commit/f33af465c5ade4e1610e75d1a3895db2198740cf))
* **Editor:** add, paste and move scripts in the middle of a block, and show which block you're in ([#2749](https://github.com/textadventures/quest/issues/2749)) ([16138b5](https://github.com/textadventures/quest/commit/16138b54e8ef35116e594550ef15fca46f4605e7))
* **Editor:** choosing a theme resets your own look, with a Reset button ([#2729](https://github.com/textadventures/quest/issues/2729)) ([7a2c0e2](https://github.com/textadventures/quest/commit/7a2c0e261a87a3b0fad2148bf6ef735e254596f3))
* **Editor:** collapse if/else branches and nested script blocks ([#2748](https://github.com/textadventures/quest/issues/2748)) ([d11f057](https://github.com/textadventures/quest/commit/d11f05763ad8bc074fd0624ec251e97666ceacef))
* **Editor:** colour pickers for colour options ([#2726](https://github.com/textadventures/quest/issues/2726)) ([ae85ea5](https://github.com/textadventures/quest/commit/ae85ea51cdbd0f0b5861c48c39c555956c51f3dd))
* **Editor:** five new themes, previews in the Theme chooser, and Hot Dog Stand retired ([#2732](https://github.com/textadventures/quest/issues/2732)) ([5007f58](https://github.com/textadventures/quest/commit/5007f58025bf596e5518f27fc905dd2710576767))
* **Editor:** game stylesheet ([#2625](https://github.com/textadventures/quest/issues/2625)) ([381a267](https://github.com/textadventures/quest/commit/381a2670fc0ee2c9374479fc899f4d0d015c8851))
* **Editor:** Interface script commands for the author hook functions ([#2653](https://github.com/textadventures/quest/issues/2653)) ([a43ae22](https://github.com/textadventures/quest/commit/a43ae226bce55cd632a186fce4e7045a4fe8b279))
* **Editor:** Interface tab options for layouts, the author hooks and the classic interface ([#2654](https://github.com/textadventures/quest/issues/2654)) ([f39f674](https://github.com/textadventures/quest/commit/f39f674109d4bd076e49458ae3277b54e6d715b9))
* **Editor:** let a walkthrough choose its random seed ([#2824](https://github.com/textadventures/quest/issues/2824)) ([8afa52b](https://github.com/textadventures/quest/commit/8afa52bcf7e27e509b7789a0df0713d699129c84))
* **Editor:** make it clear what a script selection covers ([#2750](https://github.com/textadventures/quest/issues/2750)) ([961f199](https://github.com/textadventures/quest/commit/961f199923ac4e14ce2978b45017f688b700009e))
* **Editor:** move the TAKE ALL exclusion checkbox to the Inventory tab's Advanced section ([#2518](https://github.com/textadventures/quest/issues/2518)) ([8ac8b17](https://github.com/textadventures/quest/commit/8ac8b1798e062a20e3bd9b1eed4f5e0f1045bec0))
* **Editor:** offer to remove a feature's settings when it's turned off ([#2575](https://github.com/textadventures/quest/issues/2575)) ([29921cd](https://github.com/textadventures/quest/commit/29921cd55e9be66a89aa60fc3d3c1000bf82639b))
* **Editor:** preview the game's look on the Appearance tab ([#2735](https://github.com/textadventures/quest/issues/2735)) ([f19a174](https://github.com/textadventures/quest/commit/f19a174e96019783d90a3caec6d9616837a03a88))
* **Editor:** preview the player's layout on the Interface tab ([#2738](https://github.com/textadventures/quest/issues/2738)) ([1c1680d](https://github.com/textadventures/quest/commit/1c1680d78b1c786e770ee334cf89020811b10242))
* **Editor:** regroup the Display and Interface tabs, with one theme ([#2724](https://github.com/textadventures/quest/issues/2724)) ([c46f7b5](https://github.com/textadventures/quest/commit/c46f7b5323afe7202320a79c5ae6dc97ecad057f))
* **Editor:** say that finish lets the rest of the script run ([#2579](https://github.com/textadventures/quest/issues/2579)) ([c0db92b](https://github.com/textadventures/quest/commit/c0db92b74a57af57ece3ca2d5cf89a07af815bb5))
* **Editor:** show interface changes in a running Preview ([#2687](https://github.com/textadventures/quest/issues/2687)) ([d45d6ad](https://github.com/textadventures/quest/commit/d45d6ad5fc8b44cf6f9da623091c97c9cda53ad0))
* **Editor:** show light and dark colours side by side on the Appearance tab ([#2733](https://github.com/textadventures/quest/issues/2733)) ([86f7202](https://github.com/textadventures/quest/commit/86f720252177e84c8174cbd326862dc5d75089b7))
* **Editor:** show the problems qv check finds ([#2860](https://github.com/textadventures/quest/issues/2860)) ([cd1ff4a](https://github.com/textadventures/quest/commit/cd1ff4a6a5fecc0b251d9f2d0e91cb337f3533e4))
* **Editor:** syntax-highlight the game stylesheet's CSS editor ([#2815](https://github.com/textadventures/quest/issues/2815)) ([faae235](https://github.com/textadventures/quest/commit/faae235125b6d8cd5ec14359deaadfa6d5f91fdb))
* **Editor:** themes and dark mode colours for gamebooks ([#2742](https://github.com/textadventures/quest/issues/2742)) ([403dcde](https://github.com/textadventures/quest/commit/403dcdedd452b87743c879a8d4b972809dd32dff))
* **Editor:** themes change only the look, not what's on screen ([#2739](https://github.com/textadventures/quest/issues/2739)) ([e721c83](https://github.com/textadventures/quest/commit/e721c83c63a7759a55cbb2bcb2b2e18d3731bacb))
* **Editor:** tidy the Appearance and Interface tabs ([#2740](https://github.com/textadventures/quest/issues/2740)) ([1b1fa55](https://github.com/textadventures/quest/commit/1b1fa5550beee9c03da45f4b3082918f795edaf9))
* **Editor:** translate the problems Check game shows ([#2877](https://github.com/textadventures/quest/issues/2877)) ([b045e65](https://github.com/textadventures/quest/commit/b045e65c69b5627feff77869917ed91574da70cb))
* **Editor:** warn when a game's own code relies on the legacy player UI ([#2675](https://github.com/textadventures/quest/issues/2675)) ([9d5cea7](https://github.com/textadventures/quest/commit/9d5cea71e7797210719601e5610400fd663568eb))
* **Editor:** warn when opening a game that saving will upgrade ([#2577](https://github.com/textadventures/quest/issues/2577)) ([561f84e](https://github.com/textadventures/quest/commit/561f84e824d330fca145c91576cc1449bfa18223))
* give qv agents the game's status pane ([#2696](https://github.com/textadventures/quest/issues/2696)) ([4bfede6](https://github.com/textadventures/quest/commit/4bfede619af8e8c511431aee862b2dda8bb0bcb0))
* play Quest 1–4 games in qv and HeadlessSession ([#2694](https://github.com/textadventures/quest/issues/2694)) ([1232439](https://github.com/textadventures/quest/commit/1232439b4fc945f22b28baf3de2be478934183ad))
* **Player:** 610 Core functions for the author hooks ([#2651](https://github.com/textadventures/quest/issues/2651)) ([12c1b1f](https://github.com/textadventures/quest/commit/12c1b1f6eb45a166dc5264920cba3a4956b99a18))
* **Player:** carry a game's random numbers on through a saved game ([#2823](https://github.com/textadventures/quest/issues/2823)) ([da6af92](https://github.com/textadventures/quest/commit/da6af92d343571abdb5f15a8b6791ad7ae05e4b8))
* **Player:** choose the player UI at boot, with a ?ui= override ([#2606](https://github.com/textadventures/quest/issues/2606)) ([3aa9479](https://github.com/textadventures/quest/commit/3aa9479b5c7035c5ec75f49499a85b5e4f248842))
* **Player:** copy a bug report an author can replay ([#2825](https://github.com/textadventures/quest/issues/2825)) ([8314e22](https://github.com/textadventures/quest/commit/8314e22e1cbf79edc619cc33bc9754e2a5e8f7ac))
* **Player:** dark mode versions of the margin, border and location bar colours ([#2737](https://github.com/textadventures/quest/issues/2737)) ([806cc90](https://github.com/textadventures/quest/commit/806cc905abcabe4dfd0db9953c784733c9735d08))
* **Player:** implement the QuestUI contract on the legacy UI ([#2602](https://github.com/textadventures/quest/issues/2602)) ([4e3e473](https://github.com/textadventures/quest/commit/4e3e473f4aebb5a22d787273fb0cb3f7cf93f8a9))
* **Player:** light and dark colours for a game, and a light or dark choice for players ([#2730](https://github.com/textadventures/quest/issues/2730)) ([aaacf53](https://github.com/textadventures/quest/commit/aaacf53c87a76b15c165e82a0e49864d5cd42a87))
* **Player:** LOOK IN and LOOK INSIDE list what's in a container ([#2793](https://github.com/textadventures/quest/issues/2793)) ([5ee67ba](https://github.com/textadventures/quest/commit/5ee67baa9c3e7c25bfde811f1f3fa85a458480c5))
* **Player:** redesign the Save/Load dialog ([#2829](https://github.com/textadventures/quest/issues/2829)) ([aa8fda5](https://github.com/textadventures/quest/commit/aa8fda5e25b8db2141548f03fe937c6e497ec50b))
* **Player:** reorganise the Play tab around your games and Discover ([#2881](https://github.com/textadventures/quest/issues/2881)) ([27e924d](https://github.com/textadventures/quest/commit/27e924d32838ad73eb51054b8601249b6f8b0ad2))
* **Player:** report how long each stage of a game load takes ([#2876](https://github.com/textadventures/quest/issues/2876)) ([b98c4ac](https://github.com/textadventures/quest/commit/b98c4ac9c6fc979897d392d2233b8d08d72a655a))
* **Player:** room pictures on the v2 map ([#2629](https://github.com/textadventures/quest/issues/2629)) ([ab3a7fb](https://github.com/textadventures/quest/commit/ab3a7fbacfe66f224a07c8b86814330d4c0b69b1))
* **Player:** show the available exits under the transcript on mobile ([#2581](https://github.com/textadventures/quest/issues/2581)) ([e5712af](https://github.com/textadventures/quest/commit/e5712afc9fc85a56fa7385675b9eff2fc6266233))
* **Player:** show the game on the loading screen ([#2746](https://github.com/textadventures/quest/issues/2746)) ([73b03c4](https://github.com/textadventures/quest/commit/73b03c4742af3cc1e85d12eab7129869c6a1aceb))
* **Player:** stop writing a game's default text styles inline ([#2604](https://github.com/textadventures/quest/issues/2604)) ([0d3b0ec](https://github.com/textadventures/quest/commit/0d3b0ec8011a623468277e0ff817563f6068c538))
* **Player:** v2 command bar presets ([#2633](https://github.com/textadventures/quest/issues/2633)) ([e558061](https://github.com/textadventures/quest/commit/e5580612f3c9e1ead620184620c5314b6b3c29ae))
* **Player:** v2 compass and exits strip ([#2617](https://github.com/textadventures/quest/issues/2617)) ([49d391e](https://github.com/textadventures/quest/commit/49d391ed6b92c92a7c1783a09ecee93c8206929e))
* **Player:** v2 gamebook layout ([#2634](https://github.com/textadventures/quest/issues/2634)) ([a9fff47](https://github.com/textadventures/quest/commit/a9fff4710fa0a07b607dbb216e6d84e64338826a))
* **Player:** v2 interface strings in the game's language ([#2649](https://github.com/textadventures/quest/issues/2649)) ([9332555](https://github.com/textadventures/quest/commit/9332555b228de4c9091e19595a00265b0d59fc49))
* **Player:** v2 is the default interface for games saved as 610 or later ([#2655](https://github.com/textadventures/quest/issues/2655)) ([299b30d](https://github.com/textadventures/quest/commit/299b30db2fb083d269c9367a1b757f839c6e83fc))
* **Player:** v2 layout presets ([#2622](https://github.com/textadventures/quest/issues/2622)) ([af3d26c](https://github.com/textadventures/quest/commit/af3d26c8ab2cab4f6939f70715cab32acf9bd2ae))
* **Player:** v2 links and verb menus ([#2609](https://github.com/textadventures/quest/issues/2609)) ([4ee810e](https://github.com/textadventures/quest/commit/4ee810e515e6971951f2d354f02bda97ac58c3dc))
* **Player:** v2 panes ([#2616](https://github.com/textadventures/quest/issues/2616)) ([37f8351](https://github.com/textadventures/quest/commit/37f8351b4235697ee2e9d4aa227b9c9c3fafb69b))
* **Player:** v2 picture frame ([#2621](https://github.com/textadventures/quest/issues/2621)) ([ae50d4b](https://github.com/textadventures/quest/commit/ae50d4b7fb4dd0004ef7c8e85ced7c615713a9cc))
* **Player:** v2 saving and accessibility ([#2611](https://github.com/textadventures/quest/issues/2611)) ([8d78761](https://github.com/textadventures/quest/commit/8d787616a5d28d3f70cd9fb91f8d5b9cd0214384))
* **Player:** v2 status pane and pinned status bar ([#2619](https://github.com/textadventures/quest/issues/2619)) ([a71f470](https://github.com/textadventures/quest/commit/a71f470cec7caea54e78b7de0435dfe96657b507))
* **Player:** v2 SVG map ([#2628](https://github.com/textadventures/quest/issues/2628)) ([298d04b](https://github.com/textadventures/quest/commit/298d04b7321b2466839bcf5d004c10378bfe13e7))
* **Player:** v2 text effects ([#2631](https://github.com/textadventures/quest/issues/2631)) ([46e40ed](https://github.com/textadventures/quest/commit/46e40edac67ca8efb2ed4e4e9fa30535c53277c8))
* **Player:** v2 themes and light/dark colours ([#2624](https://github.com/textadventures/quest/issues/2624)) ([7d352b0](https://github.com/textadventures/quest/commit/7d352b0b63cf22d84f237023a655aeb20a2b12ea))
* **Player:** v2 toolchain and core loop ([#2607](https://github.com/textadventures/quest/issues/2607)) ([f2bdeed](https://github.com/textadventures/quest/commit/f2bdeed5c837f9e15a62764fea297ce64cc221e5))
* **Player:** v2 transcript ([#2632](https://github.com/textadventures/quest/issues/2632)) ([b625be3](https://github.com/textadventures/quest/commit/b625be374fca31b1c7f864f234cd72e541e977bf))
* **Player:** v2 video embeds ([#2630](https://github.com/textadventures/quest/issues/2630)) ([0a53faf](https://github.com/textadventures/quest/commit/0a53faf34d229ecf5d11069b1f3979ba490541f9))
* **Player:** v2 waits, pauses, menus and questions ([#2610](https://github.com/textadventures/quest/issues/2610)) ([eb9ae10](https://github.com/textadventures/quest/commit/eb9ae100e953ccfb27cbbab7bc603ef8202d7076))
* publish qv as a dotnet tool and as standalone binaries ([#2693](https://github.com/textadventures/quest/issues/2693)) ([2cfaa5d](https://github.com/textadventures/quest/commit/2cfaa5d946a07dde6fca903a6afbaf18f6e21b18))
* show a banner on the beta site ([#2451](https://github.com/textadventures/quest/issues/2451)) ([fcee32a](https://github.com/textadventures/quest/commit/fcee32aaccd4d079ba96c9969206251b9b6bf301))
* **Site:** a beta docs site at beta.questviva.com ([#2721](https://github.com/textadventures/quest/issues/2721)) ([eb13fc0](https://github.com/textadventures/quest/commit/eb13fc0439cba80f19772237b074e8a4cb03de30))
* **Site:** add llms.txt for AI agents ([#2708](https://github.com/textadventures/quest/issues/2708)) ([d359eab](https://github.com/textadventures/quest/commit/d359eab37f961f0a2067e209fd48312cd939413e))
* **Site:** link questviva.com to the rest of textadventures.co.uk ([#2638](https://github.com/textadventures/quest/issues/2638)) ([6f99a1e](https://github.com/textadventures/quest/commit/6f99a1e14c07d91c2b98ece7ac47966a6c1dc210))
* teach agents ASL through qv mcp: instructions, docs and function lookups ([#2707](https://github.com/textadventures/quest/issues/2707)) ([bf6bba4](https://github.com/textadventures/quest/commit/bf6bba4f5d78de9c750a64ca89ed34e6f0d006a9))


### Bug Fixes

* **Desktop:** say plainly when a recent game's file has gone ([#2880](https://github.com/textadventures/quest/issues/2880)) ([735521a](https://github.com/textadventures/quest/commit/735521ac4af0b28172e1e59cf5ea1faf72c0a680))
* **Editor:** apply pending code view edits when you preview or save ([#2855](https://github.com/textadventures/quest/issues/2855)) ([32cfaa3](https://github.com/textadventures/quest/commit/32cfaa321c8f73a4c97094e37b290317971ef16e))
* **Editor:** include a language library before Core.aslx when it's added with Add Library ([#2795](https://github.com/textadventures/quest/issues/2795)) ([0f32a02](https://github.com/textadventures/quest/commit/0f32a02741eb9acd33d9c80c3cc22379c0a21ba3))
* **Editor:** indent a multi-line script's closing tag again ([#2871](https://github.com/textadventures/quest/issues/2871)) ([65bd425](https://github.com/textadventures/quest/commit/65bd42548c8c5bf59a9763359cc7c5911701eede))
* **Editor:** inset dropdown chevrons, hand cursor on dropdowns, one help icon ([#2800](https://github.com/textadventures/quest/issues/2800)) ([8d3daf4](https://github.com/textadventures/quest/commit/8d3daf464a27c52c6f01643f808b422a5224df3a))
* **Editor:** keep a field's name visible in expression mode ([#2801](https://github.com/textadventures/quest/issues/2801)) ([5ad637e](https://github.com/textadventures/quest/commit/5ad637e360e596188e6d34ab9b46f90222b0a098))
* **Editor:** keep hidden settings visible while they still take effect ([#2574](https://github.com/textadventures/quest/issues/2574)) ([5b90d8b](https://github.com/textadventures/quest/commit/5b90d8bdbca51a821c60a6bfa4c2fd626aa851d5))
* **Editor:** make the colour box editable, with a working picker, and fix undo on the Appearance tab ([#2728](https://github.com/textadventures/quest/issues/2728)) ([852843d](https://github.com/textadventures/quest/commit/852843d9a56cb3d7ccb0b7a3344d055c62597954))
* **Editor:** make the script editor's Add script highlight follow focus only ([#2883](https://github.com/textadventures/quest/issues/2883)) ([df4d7bf](https://github.com/textadventures/quest/commit/df4d7bfa2abce6f25cce433148b564b43307a3a3))
* **Editor:** play and record walkthroughs with a fixed random seed ([#2821](https://github.com/textadventures/quest/issues/2821)) ([4acfab5](https://github.com/textadventures/quest/commit/4acfab56edd9ca155f1e0f633a4c179dad5bc234))
* **Editor:** separate captions for the two full-container messages, and make "in" look exits work ([#2792](https://github.com/textadventures/quest/issues/2792)) ([416c213](https://github.com/textadventures/quest/commit/416c21394ebc8123d9af0c918ea919f9d4fb2bc7))
* **Editor:** show a page's options in stored order, and let authors reorder them ([#2799](https://github.com/textadventures/quest/issues/2799)) ([8cc3491](https://github.com/textadventures/quest/commit/8cc3491cf7815c44cd3009191e65897b52e8ea6c))
* **Editor:** show the open/close messages and "after opening/closing" scripts for Openable/Closable objects ([#2798](https://github.com/textadventures/quest/issues/2798)) ([71ea862](https://github.com/textadventures/quest/commit/71ea862fd92c0a5b0a6f8a3d79037bd13fb8a7b1))
* **Editor:** stop a scope call in the backdrop scope script hanging the game ([#2818](https://github.com/textadventures/quest/issues/2818)) ([53f68de](https://github.com/textadventures/quest/commit/53f68de3e6864c8305a721f5594294f651aa0ec2))
* **Editor:** stop Enter accepting a code-view completion ([#2816](https://github.com/textadventures/quest/issues/2816)) ([7b7522c](https://github.com/textadventures/quest/commit/7b7522c1faaca3f09ebc2e58e2e21ffde4114c62))
* **Editor:** stop the script editor freezing after edits to nested scripts ([#2867](https://github.com/textadventures/quest/issues/2867)) ([124b9eb](https://github.com/textadventures/quest/commit/124b9eb856aaba9ed35488129fb03f50988c350c))
* **Editor:** undoing a delete puts the element back in its original place in the game file ([#2796](https://github.com/textadventures/quest/issues/2796)) ([71117ae](https://github.com/textadventures/quest/commit/71117ae9c6960a16cca174c4fd532b48424cfacb))
* **Editor:** warn when a function that returns a value is named after an engine function ([#2797](https://github.com/textadventures/quest/issues/2797)) ([0f3b31d](https://github.com/textadventures/quest/commit/0f3b31d39ee0b905deb68719c7824d335d3be9c8))
* keep an unnamed exit when a later element has its automatic name ([#2789](https://github.com/textadventures/quest/issues/2789)) ([eaf8b61](https://github.com/textadventures/quest/commit/eaf8b61ba1baf12c4c83ce9bd578555919248375))
* **Player:** disable Save mid-turn in legacy (.asl/.cas) games ([#2810](https://github.com/textadventures/quest/issues/2810)) ([bb7b6ec](https://github.com/textadventures/quest/commit/bb7b6ecc3bdb3c26ca6fe8a2cc2b3c025eb4f2d9))
* **Player:** honour QDK's defaulttake message in Quest 4 games ([#2772](https://github.com/textadventures/quest/issues/2772)) ([6facb07](https://github.com/textadventures/quest/commit/6facb076ab1068460ce2cee96642efd972da6d6a))
* **Player:** keep a game's stylesheet after the classic command box's background rule ([#2826](https://github.com/textadventures/quest/issues/2826)) ([ec364af](https://github.com/textadventures/quest/commit/ec364af737edb53092d74b7bd58ca79214584eaf))
* **Player:** keep IT working after LOOK or moving, and say which object it meant ([#2865](https://github.com/textadventures/quest/issues/2865)) ([012e4a4](https://github.com/textadventures/quest/commit/012e4a4c7202ef19b41a9c90945095a07a0e22e6))
* **Player:** keep the borderless and shadow command box styles on focus ([#2752](https://github.com/textadventures/quest/issues/2752)) ([ed84da3](https://github.com/textadventures/quest/commit/ed84da3f7814976dba1c3bd2f9d6d293bff5e0f6))
* **Player:** keep turns in order when a command arrives early, and scroll correctly on v2 ([#2678](https://github.com/textadventures/quest/issues/2678)) ([01ca3b1](https://github.com/textadventures/quest/commit/01ca3b18632209372ca7627979005becdc6b6cff))
* **Player:** keyboard access to the classic panes, a dark phone drawer, and a borderless command box with no background ([#2791](https://github.com/textadventures/quest/issues/2791)) ([403198c](https://github.com/textadventures/quest/commit/403198ce4a5dbb7674262929539db89b0d185b40))
* **Player:** leave a new game's colours and verb menu font to the player ([#2727](https://github.com/textadventures/quest/issues/2727)) ([b439d84](https://github.com/textadventures/quest/commit/b439d84c58f1e2609464368bb9cced5c62c32edf))
* **Player:** leave partial matches out of the "Do you mean" menu when full matches exist ([#2873](https://github.com/textadventures/quest/issues/2873)) ([fcb37e6](https://github.com/textadventures/quest/commit/fcb37e6fbdb3d4288bb4d527fd8c1ba9ad4c28d1))
* **Player:** let IsInt and IsDouble check any value ([#2819](https://github.com/textadventures/quest/issues/2819)) ([4279a7e](https://github.com/textadventures/quest/commit/4279a7e83d8b649514f248554580646e9fbd75a7))
* **Player:** only show Begin when the browser refuses a sound the game's start plays ([#2745](https://github.com/textadventures/quest/issues/2745)) ([503b944](https://github.com/textadventures/quest/commit/503b9445663c5d98cb24d27de6a4c498e0afbfa1))
* **Player:** place rooms on the map that no exit leads to, in new and published games ([#2576](https://github.com/textadventures/quest/issues/2576)) ([dd5d5e8](https://github.com/textadventures/quest/commit/dd5d5e84f4c2f4d6e668eeaccfa5b3e2668d1f79))
* **Player:** run the command that dismisses a cancellable menu ([#2788](https://github.com/textadventures/quest/issues/2788)) ([7ccdfc3](https://github.com/textadventures/quest/commit/7ccdfc3f2dd4d66bd363b4cb2e362d130f44e883))
* **Player:** say a game was removed instead of the generic load error (HTTP 410) ([#2870](https://github.com/textadventures/quest/issues/2870)) ([20b3b91](https://github.com/textadventures/quest/commit/20b3b9110b073e93e459b1ffda92d915a4e30ab0))
* **Player:** shorten the overwrite-save prompt and fix the German start-again wording ([#2835](https://github.com/textadventures/quest/issues/2835)) ([635fbdf](https://github.com/textadventures/quest/commit/635fbdf3287c7f5a0ac1701681af9170feda007b))
* **Player:** space gamebook pages with CSS, not blank lines ([#2744](https://github.com/textadventures/quest/issues/2744)) ([ba3f3ad](https://github.com/textadventures/quest/commit/ba3f3ad7a1d07a2ccbc9d3a31c1acad76313e4f7))
* **Player:** stop a command stealing a legacy menu or question's answer ([#2811](https://github.com/textadventures/quest/issues/2811)) ([b01a21a](https://github.com/textadventures/quest/commit/b01a21af52cb930879690f1f63ceb3c2c4b71bea))
* **Player:** warn in the console when a game prints a &lt;script&gt;, which the new interface doesn't run ([#2787](https://github.com/textadventures/quest/issues/2787)) ([0e9a5c4](https://github.com/textadventures/quest/commit/0e9a5c47e94770997b65be272dd1687b1581ed0f))
* send the web player's progress reports with fetch, so content blockers don't drop them ([#2869](https://github.com/textadventures/quest/issues/2869)) ([38aca8c](https://github.com/textadventures/quest/commit/38aca8ce656981b7490aa283e12d06e8d86c04cd))
* **Site:** restore the phone menu and logo size on questviva.com ([#2639](https://github.com/textadventures/quest/issues/2639)) ([08c43ff](https://github.com/textadventures/quest/commit/08c43ff1a3677b60519b07d1757b04a15e2d533d))
* stop include cycles from overflowing the stack ([#2879](https://github.com/textadventures/quest/issues/2879)) ([a43ec42](https://github.com/textadventures/quest/commit/a43ec42eab27056bf6c1f620c759e077f150e3f3))


### Performance Improvements

* **Editor:** shrink the script data the script editor reloads after each edit ([#2868](https://github.com/textadventures/quest/issues/2868)) ([0e30eff](https://github.com/textadventures/quest/commit/0e30eff26e67aa54cf19a7d8571aa08801105722))


### Code Refactoring

These change the API of the QuestViva NuGet packages, and break code that uses it. They make no difference to playing or writing games.

* make GameQuery take the game's bytes, not a path ([#2463](https://github.com/textadventures/quest/issues/2463)) ([a92f9fc](https://github.com/textadventures/quest/commit/a92f9fc6b779f6b55ded9701b7b6b0aa60aadeac))
* replace IGameDataProvider with a plain GameData ([#2464](https://github.com/textadventures/quest/issues/2464)) ([3266a6c](https://github.com/textadventures/quest/commit/3266a6c9f39fd33afd5771255c5c7f3ea399dbae))

## [6.0.4](https://github.com/textadventures/quest/compare/v6.0.3...v6.0.4) (2026-11-08)


### Features

* **Player:** report how far a game from textadventures.co.uk got ([#2746](https://github.com/textadventures/quest/issues/2746)) ([15c9a33](https://github.com/textadventures/quest/commit/15c9a331498d2973b7b182afef3e2ff115b2c9c2))


### Bug Fixes

* **Editor:** keep edits to a script with a commented-out brace in a block ([#2770](https://github.com/textadventures/quest/issues/2770)) ([be716a0](https://github.com/textadventures/quest/commit/be716a0d17bf6d203e66e6d0900d9206f061f865))
* **Editor:** keep library original after copy-and-rename ([#2555](https://github.com/textadventures/quest/issues/2555)) ([#2563](https://github.com/textadventures/quest/issues/2563)) ([7bef2de](https://github.com/textadventures/quest/commit/7bef2dea596ec8d43481a350ff96dba265002219))
* **Editor:** keep listextend fields when copying a type into the game and saving ([#2758](https://github.com/textadventures/quest/issues/2758)) ([9364d63](https://github.com/textadventures/quest/commit/9364d6353fa6a13bb3d1b3dd6208959d3978eda2))
* **Editor:** leave earlier publish output out of the Publish package ([#2714](https://github.com/textadventures/quest/issues/2714)) ([836a149](https://github.com/textadventures/quest/commit/836a1499af60948d26f0f4972a9bd54fb679bcfb))
* **Editor:** let library element panels scroll ([#2767](https://github.com/textadventures/quest/issues/2767)) ([0ea799b](https://github.com/textadventures/quest/commit/0ea799bdac34f8ff56ddbd186835d368e2ba16b6))
* **Editor:** load a nameless &lt;attr&gt; from Quest 5.9 as an attribute named attr ([#2778](https://github.com/textadventures/quest/issues/2778)) ([2a1e819](https://github.com/textadventures/quest/commit/2a1e819dd6cba20c5f086e44cc16b052f671ed8c))
* **Editor:** stop multi-line text gaining whitespace on every save ([#2623](https://github.com/textadventures/quest/issues/2623)) ([18651f1](https://github.com/textadventures/quest/commit/18651f1a9844fe2857805262adef44fb04474517))
* **Player:** don't hang when a prompt's answer arrives after it's over ([#2684](https://github.com/textadventures/quest/issues/2684)) ([ed6c117](https://github.com/textadventures/quest/commit/ed6c1172db14e11ef961469ca28e7ebf31648f50))
* **Player:** don't open the on-screen keyboard by itself on touch devices ([#2773](https://github.com/textadventures/quest/issues/2773)) ([3388569](https://github.com/textadventures/quest/commit/338856912dde52b34222d70b750c63858468f53c))
* **Player:** keep a published game's borderless or shadow command box on focus ([#2764](https://github.com/textadventures/quest/issues/2764)) ([e3f361e](https://github.com/textadventures/quest/commit/e3f361ec2d7054048e0ea5438716569f1eb4c7f1))
* **Player:** make the restart command restart the game in place ([#2583](https://github.com/textadventures/quest/issues/2583)) ([0e41321](https://github.com/textadventures/quest/commit/0e41321a63caf7bbc75b026df3dba3a50c7b8d44))
* **Player:** stop online games' images shifting the page or scrolling short ([#2580](https://github.com/textadventures/quest/issues/2580)) ([dfd3db0](https://github.com/textadventures/quest/commit/dfd3db08024f115c2aac32ffc305af59b9ecbe1f))
* **Player:** unescape quotes in the echoed ShowMenu response ([#2760](https://github.com/textadventures/quest/issues/2760)) ([7c864e9](https://github.com/textadventures/quest/commit/7c864e9b195a2c58347eb3203064c63a7b2ecf19))

## [6.0.3](https://github.com/textadventures/quest/compare/v6.0.2...v6.0.3) (2026-10-23)


### Features

* **Editor:** copy and paste any element in the tree, with a right-click menu ([#2588](https://github.com/textadventures/quest/issues/2588)) ([444b17c](https://github.com/textadventures/quest/commit/444b17ca240df36cf2fb535f01eef674fc58aa7d))


### Bug Fixes

* **Editor:** load deeply nested scripts and stop them squeezing ([#2587](https://github.com/textadventures/quest/issues/2587)) ([94c431e](https://github.com/textadventures/quest/commit/94c431e0e071041efa04494e7316cb90abe031f0))
* **Editor:** show rooms added with Add Room as rooms ([#2392](https://github.com/textadventures/quest/issues/2392)) ([#2569](https://github.com/textadventures/quest/issues/2569)) ([d1f4b23](https://github.com/textadventures/quest/commit/d1f4b2349fdcc8daba91d6126394a699013e1221))
* **Player:** format numbers and characters independently of the player's locale ([#2564](https://github.com/textadventures/quest/issues/2564)) ([fbc3e2c](https://github.com/textadventures/quest/commit/fbc3e2c684ce35677c8e48abd969b629ddf74abf))
* **Player:** load games with a malformed dynamic template ([#2566](https://github.com/textadventures/quest/issues/2566)) ([c5b45a3](https://github.com/textadventures/quest/commit/c5b45a3ef31330aedd52d060f966382d7fa97150))
* **Player:** resolve array-indexed room names in Quest 4 goto and move ([#2572](https://github.com/textadventures/quest/issues/2572)) ([5304671](https://github.com/textadventures/quest/commit/53046712ae4d38728bd4044a60cbf49594ebfce4))
* **Player:** restore Quest 4 object record behaviour lost in translation ([#2565](https://github.com/textadventures/quest/issues/2565)) ([8167f27](https://github.com/textadventures/quest/commit/8167f27dec2bf49c15ed8389dedfe939e829415e))
* **Player:** undo each turn only once after an undo ([#2567](https://github.com/textadventures/quest/issues/2567)) ([8f27b66](https://github.com/textadventures/quest/commit/8f27b66b0d06b6319375be804e0088945f6005ea))

## [6.0.2](https://github.com/textadventures/quest/compare/v6.0.1...v6.0.2) (2026-10-13)


### Bug Fixes

* **Editor:** stop nested script blocks squeezing at each level ([#2546](https://github.com/textadventures/quest/issues/2546)) ([4d59f56](https://github.com/textadventures/quest/commit/4d59f56cb3e177d34338ddc959af2fe4368568af))
* **Player:** let pronouns resolve to visible objects outside a command's scope ([#2545](https://github.com/textadventures/quest/issues/2545)) ([a4fc616](https://github.com/textadventures/quest/commit/a4fc6168acf7b270d3450bba1cee5b405230a333))

## [6.0.1](https://github.com/textadventures/quest/compare/v6.0.0...v6.0.1) (2026-10-08)


### Bug Fixes

* **Desktop:** apply a game's own stylesheets when playing from the desktop app ([#2531](https://github.com/textadventures/quest/issues/2531)) ([b5804bb](https://github.com/textadventures/quest/commit/b5804bba1cdb1022fe47b1f68412cc755c13a9f4))
* **Editor:** correct the clash message for adding an "enter" verb ([#2527](https://github.com/textadventures/quest/issues/2527)) ([a1fa01b](https://github.com/textadventures/quest/commit/a1fa01b7c4d8e1890e46ab05e6b7efa04eae1a0d))
* load game elements written on a single line ([#2522](https://github.com/textadventures/quest/issues/2522)) ([5ec6f46](https://github.com/textadventures/quest/commit/5ec6f46ce4a822c74f2b9170d10c5a9f419ab7c9))
* **Player:** allow multi-state garments with no attribute bonuses ([#2525](https://github.com/textadventures/quest/issues/2525)) ([2d4de6d](https://github.com/textadventures/quest/commit/2d4de6deb00e7c3618c3d7c5028a9b98fdb51f9b))
* **Player:** call ASLEvent handlers that take no parameters ([#2524](https://github.com/textadventures/quest/issues/2524)) ([6ac1065](https://github.com/textadventures/quest/commit/6ac106519042f7964151ee3a712df41dd10f5530))
* **Player:** explain an unset attribute used as a condition ([#2529](https://github.com/textadventures/quest/issues/2529)) ([6fd3cbf](https://github.com/textadventures/quest/commit/6fd3cbfe05b876ffc2c7b6d919e747c28cdaab15))
* **Player:** fit embedded videos to narrow screens ([#2526](https://github.com/textadventures/quest/issues/2526)) ([c83cf8a](https://github.com/textadventures/quest/commit/c83cf8a02cd7bda6fae78e9e4c227377f8a85493))
* **Player:** format numbers invariantly in string concatenation ([#2501](https://github.com/textadventures/quest/issues/2501)) ([9917b29](https://github.com/textadventures/quest/commit/9917b29c38e710913b76bcbc5f9901bdee0587a4))
* **Player:** format Quest 4 numeric variables with the invariant culture ([#2502](https://github.com/textadventures/quest/issues/2502)) ([0a52db2](https://github.com/textadventures/quest/commit/0a52db23104debecfb5d8828e2144b439c50939c))
* **Player:** let authors hide carried objects from the inventory ([#2516](https://github.com/textadventures/quest/issues/2516)) ([6fac24b](https://github.com/textadventures/quest/commit/6fac24bd6df3064c2a5666abc90910a3bdb303eb))
* **Player:** restore the command bar's style after loading a save ([#2528](https://github.com/textadventures/quest/issues/2528)) ([52cf6f7](https://github.com/textadventures/quest/commit/52cf6f795ddeae9c14e8c224bf3141f20635ab76))
* **Player:** show a dialogue's options again after undoing back into it ([#2530](https://github.com/textadventures/quest/issues/2530)) ([2d20a41](https://github.com/textadventures/quest/commit/2d20a4106df8260115dfde794fb899fd0da7467e))
* **Player:** show a Quest 4 start script's enter prompt ([#2503](https://github.com/textadventures/quest/issues/2503)) ([5388f2b](https://github.com/textadventures/quest/commit/5388f2b93668614b58f3cf76333a470545ee39f9))
* **Player:** stop {if} replacing "this" inside other words ([#2523](https://github.com/textadventures/quest/issues/2523)) ([8ef4b83](https://github.com/textadventures/quest/commit/8ef4b83610be0effed22f0a222acb8cfbf590e44))

## [6.0.0](https://github.com/textadventures/quest/compare/v6.0.0-rc.4...v6.0.0) (2026-10-03)


### Bug Fixes

* **Editor:** fix nested commas in expression templates and tidy the "player's choice from a menu" editor ([#2438](https://github.com/textadventures/quest/issues/2438)) ([b8f8d79](https://github.com/textadventures/quest/commit/b8f8d790bf8b0f27ce99b9509dc3db2b2136c094))
* **Player:** update Greek language library ([#2423](https://github.com/textadventures/quest/issues/2423)) ([30d95c5](https://github.com/textadventures/quest/commit/30d95c532dac315293e04dfb32d02f5301ef1192))


### Miscellaneous Chores

* release 6.0.0 ([#2443](https://github.com/textadventures/quest/issues/2443)) ([32bac23](https://github.com/textadventures/quest/commit/32bac236a5c7500b42f5c7e0444ba272d9b7da10))

## [6.0.0-rc.4](https://github.com/textadventures/quest/compare/v6.0.0-rc.3...v6.0.0-rc.4) (2026-09-25)


### Features

* **Editor:** searchable object pickers; fix names with spaces in pickers ([#2411](https://github.com/textadventures/quest/issues/2411)) ([274e840](https://github.com/textadventures/quest/commit/274e840913bf1a89b48278627637eacf8ed7ff73))


### Bug Fixes

* core text tidy-up and Quest Viva naming in editor help text ([#2407](https://github.com/textadventures/quest/issues/2407)) ([2af42fa](https://github.com/textadventures/quest/commit/2af42fa83849499cc32f2ef685e05f1389e7f2c9))
* **Editor:** preserve an object's parent when it's defined in a library ([#2421](https://github.com/textadventures/quest/issues/2421)) ([83b3ad2](https://github.com/textadventures/quest/commit/83b3ad2cdddd93cbb54dab4d15feb5573bbed09d))
* **Editor:** surface parse errors in the script code view instead of discarding them ([#2419](https://github.com/textadventures/quest/issues/2419)) ([9192ed9](https://github.com/textadventures/quest/commit/9192ed9548ac48edbb5676bda0baeaf145ac05da))
* **Engine:** attributes named after a reserved element don't corrupt saves ([#2416](https://github.com/textadventures/quest/issues/2416)) ([087c1a9](https://github.com/textadventures/quest/commit/087c1a9080d49be4eee470e86773857c2349bfc9))
* **Engine:** DiceRoll negative-branch length, page-link echo, layout heading, menu-response typo ([#2409](https://github.com/textadventures/quest/issues/2409)) ([a09130d](https://github.com/textadventures/quest/commit/a09130d7b5310c7835d5c8d452abe596d30c0845))
* **Engine:** don't crash when a custom format overrides a built-in status attribute ([#2417](https://github.com/textadventures/quest/issues/2417)) ([4b7bb45](https://github.com/textadventures/quest/commit/4b7bb45b49a9b4e3106c1fecf21cff73e1a4087c))
* **Engine:** don't end the turn when a blocking prompt resumes ([#2413](https://github.com/textadventures/quest/issues/2413)) ([22b00f9](https://github.com/textadventures/quest/commit/22b00f9a12c0cfd1319df3b5971987c9a5ac58cd))
* **Engine:** don't end the turn when a non-blocking wait/get input/ask/show menu opens ([#2412](https://github.com/textadventures/quest/issues/2412)) ([ae696d4](https://github.com/textadventures/quest/commit/ae696d4b28f5b989ba97ad4145fe2c66a801c18b))
* **PlayerCore:** add missing MIME types for embedded game files ([#2418](https://github.com/textadventures/quest/issues/2418)) ([6f2c268](https://github.com/textadventures/quest/commit/6f2c2689781415dd29208b3e945a61c0375e1b7c))
* **PlayerCore:** run timer ticks between debugger walkthrough steps ([#2415](https://github.com/textadventures/quest/issues/2415)) ([5e0b69b](https://github.com/textadventures/quest/commit/5e0b69bd4e33ac9e75049d223a1ab65f7d1358c8))

## [6.0.0-rc.3](https://github.com/textadventures/quest/compare/v6.0.0-rc.2...v6.0.0-rc.3) (2026-09-23)


### Features

* **ElectronApp:** package prereleases as a separate Quest Viva Beta app ([#2322](https://github.com/textadventures/quest/issues/2322)) ([0d75413](https://github.com/textadventures/quest/commit/0d754131c42e73ccb5999fc230aaf163aa9fae75))


### Bug Fixes

* **AppShell:** make Options list "+ New Page" work for top-level gamebook pages ([#2406](https://github.com/textadventures/quest/issues/2406)) ([5e2b362](https://github.com/textadventures/quest/commit/5e2b362f77424bf1ee47c38db636e3cee5a96913))
* **AppShell:** reset object/exit script params to empty, not quoted string ([#2404](https://github.com/textadventures/quest/issues/2404)) ([8dd2886](https://github.com/textadventures/quest/commit/8dd2886cd9c50ded843b341de2e2f2f4dfec90a8))
* **Engine:** correct Core messages and allow .ogg in sound pickers ([#2326](https://github.com/textadventures/quest/issues/2326)) ([2c7f93c](https://github.com/textadventures/quest/commit/2c7f93c19bff7bdce346f4f75d94735fa2bcf96a))
* **Engine:** let ScopeCommands run before game.pov is set ([#2318](https://github.com/textadventures/quest/issues/2318)) ([b4dcca5](https://github.com/textadventures/quest/commit/b4dcca54cdfa2e59b876bc6995bfa7b4f08cbb28))
* **Engine:** point the editor's help links at the current documentation ([#2370](https://github.com/textadventures/quest/issues/2370)) ([6d51971](https://github.com/textadventures/quest/commit/6d51971799e54e2e26336319a50d9c63043901ad))
* make Cut/Paste of tree objects correctly undoable ([#2403](https://github.com/textadventures/quest/issues/2403)) ([86d086e](https://github.com/textadventures/quest/commit/86d086e3c69baea6e08f6500488ed6e4aa1de81c))
* **PlayerCore:** keep the Save/Load button reachable after a game finishes ([#2405](https://github.com/textadventures/quest/issues/2405)) ([de263b4](https://github.com/textadventures/quest/commit/de263b4ca808633be1f961ccb2909bd05acbcf13))

## [6.0.0-rc.2](https://github.com/textadventures/quest/compare/v6.0.0-rc.1...v6.0.0-rc.2) (2026-09-16)


### Features

* **AppShell:** merge Publish and Export as HTML into one dialog ([#2313](https://github.com/textadventures/quest/issues/2313)) ([e3b0e6d](https://github.com/textadventures/quest/commit/e3b0e6d6f964bc75cfa14a9d0fdd787f3e6a71e6))


### Bug Fixes

* **Engine:** allow list and dictionary attribute names with spaces ([#2312](https://github.com/textadventures/quest/issues/2312)) ([7d5ffb8](https://github.com/textadventures/quest/commit/7d5ffb8665754392fd72906d020dd40123f6c5c9))
* **Engine:** calculate map coordinates for invisible exits, not just visible ones ([#2300](https://github.com/textadventures/quest/issues/2300)) ([a48828b](https://github.com/textadventures/quest/commit/a48828b693b43edfd87add11623c2b2bd9d8c72d))
* **Engine:** match FLEE precedence for and/or/xor and integer not ([#2316](https://github.com/textadventures/quest/issues/2316)) ([8ddbe3a](https://github.com/textadventures/quest/commit/8ddbe3a3ecad88a690f5bc6dbffa991bac463c0a))
* **Engine:** treat and/or/xor as bitwise operators on integers ([#2315](https://github.com/textadventures/quest/issues/2315)) ([ee9e3c7](https://github.com/textadventures/quest/commit/ee9e3c781ea7e039f872335de8cc95d28c381214))


### Performance Improvements

* **PlayerCore:** move player UI resources out of PlayerCore into WebPlayer ([#2302](https://github.com/textadventures/quest/issues/2302)) ([b4e3522](https://github.com/textadventures/quest/commit/b4e35226347bc1a2361b02b972d17470453ae1b6))

## [6.0.0-rc.1](https://github.com/textadventures/quest/compare/v6.0.0-beta.61...v6.0.0-rc.1) (2026-09-14)


### Features

* **Engine:** render Ask/ShowMenu inline in the transcript for v600 games ([#2288](https://github.com/textadventures/quest/issues/2288)) ([945ccb6](https://github.com/textadventures/quest/commit/945ccb66f5af59668be34756c58b61f2c6b4c622))
* **WasmPlayer:** add expression evaluation and a manual clock for replaying walkthroughs ([#2295](https://github.com/textadventures/quest/issues/2295)) ([3cbfdc5](https://github.com/textadventures/quest/commit/3cbfdc564871e6b68bf05a1919dcb60438206df0))
* **WasmPlayer:** add seed and transcript-capture hooks for replaying walkthroughs ([#2294](https://github.com/textadventures/quest/issues/2294)) ([f2c711b](https://github.com/textadventures/quest/commit/f2c711bd557e41cb647fd3d5d16fdd65a4697dbf))


### Bug Fixes

* **AppShell:** hide built-in default types from attributes editor's add-type list ([#2282](https://github.com/textadventures/quest/issues/2282)) ([ec601a0](https://github.com/textadventures/quest/commit/ec601a0b73f91e99653da3c80ed694ae0ae2562a))
* **AppShell:** validate expressions for mismatched brackets/quotes before saving ([#2281](https://github.com/textadventures/quest/issues/2281)) ([0221329](https://github.com/textadventures/quest/commit/0221329e642c90ed3b59b5b0242abde02ccd4406))
* **Engine:** name the drop script's "successful" parameter correctly in the editor label ([#2285](https://github.com/textadventures/quest/issues/2285)) ([38b99ee](https://github.com/textadventures/quest/commit/38b99ee8bae3e2110b464b3f58a9b7c852c47948))
* harden Engine/EditorCore against null-input edge cases found by nullable audit ([#2278](https://github.com/textadventures/quest/issues/2278)) ([3abdb53](https://github.com/textadventures/quest/commit/3abdb5361509656c3f493f373ee7252506cd291e))
* materialize firsttime's otherwise branch on first add ([#2292](https://github.com/textadventures/quest/issues/2292)) ([20b0f4a](https://github.com/textadventures/quest/commit/20b0f4a60871bbccbbcafd401e9db8d8f4537a29))
* refresh tree title live when editing a Command's pattern ([#2293](https://github.com/textadventures/quest/issues/2293)) ([7dc8949](https://github.com/textadventures/quest/commit/7dc89499a101444aea46951ed12b9cd7e974e13d))
* stop homepage title tag rendering as duplicate "Quest Viva | Quest Viva" ([#2290](https://github.com/textadventures/quest/issues/2290)) ([aae7417](https://github.com/textadventures/quest/commit/aae7417fee8d491b814f768eaf47c9a369d6a4f0))
* strip dev-facing HTML comments from exported game HTML ([#2299](https://github.com/textadventures/quest/issues/2299)) ([2b17804](https://github.com/textadventures/quest/commit/2b17804872442a774de355a6e5e273ec1969a517))
* title exported HTML games with their own name ([#2298](https://github.com/textadventures/quest/issues/2298)) ([73345d0](https://github.com/textadventures/quest/commit/73345d02c1e505268e1d0a09fb6439fa0f13aaa4))
* **WasmPlayer:** show real .NET exception messages instead of resource keys ([#2296](https://github.com/textadventures/quest/issues/2296)) ([67d5e94](https://github.com/textadventures/quest/commit/67d5e94c5357f32e6a28ceee93cc6d5ef84d9acb))


### Performance Improvements

* ship IL-trimmed WASM bundles via dotnet publish ([#2291](https://github.com/textadventures/quest/issues/2291)) ([0b4d4cf](https://github.com/textadventures/quest/commit/0b4d4cfb787170d344aa657a993ae157f007dc17))


### Documentation

* note that prerelease-type config changes need a Release-As seed ([fb2bef2](https://github.com/textadventures/quest/commit/fb2bef20e74101a57e60dd6cd61252a91932adde))

## [6.0.0-beta.61](https://github.com/textadventures/quest/compare/v6.0.0-beta.60...v6.0.0-beta.61) (2026-09-12)


### Bug Fixes

* **WasmPlayer:** fix Windows argv-quoting bug breaking Electron release build ([#2275](https://github.com/textadventures/quest/issues/2275)) ([8f38279](https://github.com/textadventures/quest/commit/8f382798387dbfd5784f49dc73fd6f086329b857))

## [6.0.0-beta.60](https://github.com/textadventures/quest/compare/v6.0.0-beta.59...v6.0.0-beta.60) (2026-09-11)


### Features

* add `UUID://...//` zip comment when publishing `.quest` file ([#2231](https://github.com/textadventures/quest/issues/2231)) ([f41f59a](https://github.com/textadventures/quest/commit/f41f59a8953423f530005945d38a63533b22eb5c))
* add numeric `<versioncode>` field for games ([#2229](https://github.com/textadventures/quest/issues/2229)) ([c13b88b](https://github.com/textadventures/quest/commit/c13b88b61d39b1c60569ee703df7146b81936a2c))
* **AppShell:** add contextual help links to element editor tabs ([#2221](https://github.com/textadventures/quest/issues/2221)) ([942809e](https://github.com/textadventures/quest/commit/942809e0eec1ac4aa9fcda04fba17962fe31f272))
* **AppShell:** deep-link script commands into the documentation ([#2216](https://github.com/textadventures/quest/issues/2216)) ([4049fd6](https://github.com/textadventures/quest/commit/4049fd62fc3f5add2ea3765fc0b3b2c54b8d6a36))
* **AppShell:** link to the documentation site from the editor and Home ([#2214](https://github.com/textadventures/quest/issues/2214)) ([d2dbb87](https://github.com/textadventures/quest/commit/d2dbb876c60d8cc8576b019d4de436fe425d25de))
* embed `metadata.iFiction` in published `.quest` packages ([#2230](https://github.com/textadventures/quest/issues/2230)) ([a35e3ba](https://github.com/textadventures/quest/commit/a35e3bad4177fed02e80eb478d1706a99b2617b0))
* Embed IFID in exported HTML ([#2237](https://github.com/textadventures/quest/issues/2237)) ([0dc61e6](https://github.com/textadventures/quest/commit/0dc61e66cfa7135fab2f620e07f6df368382b800))
* support exporting a ZIP that includes the player ([#2236](https://github.com/textadventures/quest/issues/2236)) ([8784a10](https://github.com/textadventures/quest/commit/8784a10949fe683ec2e353bc88d873998683a015))


### Bug Fixes

* **Engine:** don't write a byte order mark into published packages' game.aslx ([#2269](https://github.com/textadventures/quest/issues/2269)) ([551830e](https://github.com/textadventures/quest/commit/551830ea64044f5494384de26fd00a1bcb844b6f))
* **Engine:** share one Random per WorldModel across all expressions ([#2271](https://github.com/textadventures/quest/issues/2271)) ([132d49b](https://github.com/textadventures/quest/commit/132d49b18baa3a192debfdadc2f10095df06b9df))
* fix "Export as single file" ([#2235](https://github.com/textadventures/quest/issues/2235)) ([6c6c6cf](https://github.com/textadventures/quest/commit/6c6c6cf359c49baf32434c6ffe5d514f82f3674b))
* **Site:** move legacy redirects out of _redirects, which silently dropped 585 ([#2218](https://github.com/textadventures/quest/issues/2218)) ([3c259f8](https://github.com/textadventures/quest/commit/3c259f89f9daf313c87408e5a6cd1d05894e1f4c))
* **Site:** move the function reference out of the reserved /functions/ path ([#2219](https://github.com/textadventures/quest/issues/2219)) ([76fd374](https://github.com/textadventures/quest/commit/76fd374f1dd679c740793cdade4c8d4960b22f53))
* **WasmPlayer:** don't stop accepting commands when a UI call throws ([#2272](https://github.com/textadventures/quest/issues/2272)) ([7b034fc](https://github.com/textadventures/quest/commit/7b034fce920f0078d7f2e559810088bd0887d62a))

## [6.0.0-beta.59](https://github.com/textadventures/quest/compare/v6.0.0-beta.58...v6.0.0-beta.59) (2026-09-06)


### Features

* **Engine:** add StringListCompact Core library function ([#2204](https://github.com/textadventures/quest/issues/2204)) ([d8a35e7](https://github.com/textadventures/quest/commit/d8a35e76881c39494a5c03702011efc41e9569ae))


### Bug Fixes

* **ElectronApp:** set up the macOS signing keychain instead of letting electron-builder do it ([#2196](https://github.com/textadventures/quest/issues/2196)) ([ef3326d](https://github.com/textadventures/quest/commit/ef3326df3791999788be8e5dcb0b1d8b6cafd8f0))
* **Engine:** list carried scenery objects in the INVENTORY command ([#2201](https://github.com/textadventures/quest/issues/2201)) ([fe77778](https://github.com/textadventures/quest/commit/fe77778ef496461d48d8673634c7656306584a65))
* **Engine:** remove German enter verb clashing with go command ([#2198](https://github.com/textadventures/quest/issues/2198)) ([e0c0c6a](https://github.com/textadventures/quest/commit/e0c0c6af51b00f86b0f79a52caf290b318e47eff))
* **Engine:** stop cloned function-call parameters entering the undo log ([#2205](https://github.com/textadventures/quest/issues/2205)) ([220ca1c](https://github.com/textadventures/quest/commit/220ca1c2b4c24e76584f63979015af6224a08b5e))
* **PlayerCore:** fall back to inserting a CSS rule when a selector isn't found ([#2210](https://github.com/textadventures/quest/issues/2210)) ([e5539e4](https://github.com/textadventures/quest/commit/e5539e441a51ec7241291faf5b167e9e58d44c89))
* **PlayerCore:** merge duplicate focusCommandInput definitions ([#2211](https://github.com/textadventures/quest/issues/2211)) ([cdcf8e9](https://github.com/textadventures/quest/commit/cdcf8e9a2481231bf01a3cb2b2062f7f449fea93))
* **PlayerCore:** size the player chrome for touch on narrow windows ([#2207](https://github.com/textadventures/quest/issues/2207)) ([942a04c](https://github.com/textadventures/quest/commit/942a04c6f126a67da06783c4f1ef4b9e25f7c347))
* **PlayerCore:** stop the command bar flickering when a wait or pause ends ([#2208](https://github.com/textadventures/quest/issues/2208)) ([edf4fef](https://github.com/textadventures/quest/commit/edf4fef356d1fc6c49e0dd524af527dbf19c337d))
* **PlayerCore:** stop the ShowMenu dialog clipping long options ([#2202](https://github.com/textadventures/quest/issues/2202)) ([5dbfd33](https://github.com/textadventures/quest/commit/5dbfd33755321f53b7b12cddcb11c60c092da299))
* **WasmPlayer:** add crossorigin to single-file export's CDN stylesheets ([#2209](https://github.com/textadventures/quest/issues/2209)) ([f2258d7](https://github.com/textadventures/quest/commit/f2258d7e32368bbd995e19007eeb68070522905d))
* **WebPlayer:** stop legacy request(Quit) crashing the quit command ([#2203](https://github.com/textadventures/quest/issues/2203)) ([cf2663b](https://github.com/textadventures/quest/commit/cf2663bcdbf2bbedd0a7e9c71c400927b1a299ca))

## [6.0.0-beta.58](https://github.com/textadventures/quest/compare/v6.0.0-beta.57...v6.0.0-beta.58) (2026-09-05)


### Performance Improvements

* **WasmPlayer:** cache static assets immutably instead of revalidating ~210 per load ([#2190](https://github.com/textadventures/quest/issues/2190)) ([7227971](https://github.com/textadventures/quest/commit/72279718283939078267a9885f8a9f0108f8ce0f))
* **WasmPlayer:** start the runtime download up front instead of behind the game fetch ([#2191](https://github.com/textadventures/quest/issues/2191)) ([9e02aa7](https://github.com/textadventures/quest/commit/9e02aa7b2b880f9fe76804e093a366a16847ce1a))

## [6.0.0-beta.57](https://github.com/textadventures/quest/compare/v6.0.0-beta.56...v6.0.0-beta.57) (2026-09-04)


### Bug Fixes

* **AppShell:** stop expression-mode script params reverting to simple mode ([#2171](https://github.com/textadventures/quest/issues/2171)) ([91920cd](https://github.com/textadventures/quest/commit/91920cdb08d7e0e70949b6381a84ceaa0e91231d))
* **Engine:** don't treat string concatenation with an unset attribute as an error ([#2188](https://github.com/textadventures/quest/issues/2188)) ([c32d080](https://github.com/textadventures/quest/commit/c32d080009b5a5b8fe562ca003335fcef26bc41b))
* **Engine:** drain the 'on ready' queue once at the turn boundary, not reentrantly ([#2182](https://github.com/textadventures/quest/issues/2182)) ([7afad59](https://github.com/textadventures/quest/commit/7afad59d618c59869938cc7274e32368cbcf66e8))
* **Engine:** friendly error instead of NullReferenceException for unset attributes ([#2167](https://github.com/textadventures/quest/issues/2167)) ([7876e1a](https://github.com/textadventures/quest/commit/7876e1a181c223e93f44af820c609e9fba76bce8))
* **Engine:** reject play sound wait+loop combination instead of hanging forever ([#2170](https://github.com/textadventures/quest/issues/2170)) ([a3dc09e](https://github.com/textadventures/quest/commit/a3dc09e9ee27049cbcb05c3b271d04cddf9cd8c9))
* **Engine:** retarget Core.aslx location-bar styling to #qv-status ([#2169](https://github.com/textadventures/quest/issues/2169)) ([2e72af9](https://github.com/textadventures/quest/commit/2e72af9fed3cfdaee093f6faf0470ea1647b6824))
* **Engine:** stop deferring 'on ready' during an unrelated wait/get input/ask/show menu callback ([#2177](https://github.com/textadventures/quest/issues/2177)) ([7e4a931](https://github.com/textadventures/quest/commit/7e4a931699b776eae266a2a87db659af80708949))

## [6.0.0-beta.56](https://github.com/textadventures/quest/compare/v6.0.0-beta.55...v6.0.0-beta.56) (2026-08-28)


### Bug Fixes

* add expression control and hide-when-empty to script-parameter editors ([#2164](https://github.com/textadventures/quest/issues/2164)) ([d9f84c9](https://github.com/textadventures/quest/commit/d9f84c98349ca4675b1cd4e3f5364bebf3fbfd90))
* **AppShell:** default new rooms to top level, fix Combobox label/value mixup ([#2161](https://github.com/textadventures/quest/issues/2161)) ([f63ad3e](https://github.com/textadventures/quest/commit/f63ad3e658a5d409832e88251cb801acbbeb2ee5))
* **AppShell:** expression-editor parity for if/set/foreach templates ([#2151](https://github.com/textadventures/quest/issues/2151)) ([60f23dc](https://github.com/textadventures/quest/commit/60f23dca7602f234809b8942c626f1a111b683a3))
* **AppShell:** remove dead &lt;filefiltername&gt; and &lt;preview/&gt; hints ([#2152](https://github.com/textadventures/quest/issues/2152)) ([f4b107b](https://github.com/textadventures/quest/commit/f4b107b14cf6260d39ffcfdf7019b09aa3ae4f12))
* **AppShell:** remove dead &lt;keyname&gt; control hint ([#2153](https://github.com/textadventures/quest/issues/2153)) ([df18dce](https://github.com/textadventures/quest/commit/df18dce8a90e2d2aa4719e9df86432d1422ae2c1))
* **AppShell:** remove redundant pane header labels in editor ([#2144](https://github.com/textadventures/quest/issues/2144)) ([dd3f6b3](https://github.com/textadventures/quest/commit/dd3f6b31b237a79a4634d067f6fa06d9207813aa))
* **AppShell:** stop Enter-confirm from re-triggering the trigger button in modals ([#2160](https://github.com/textadventures/quest/issues/2160)) ([60f73e8](https://github.com/textadventures/quest/commit/60f73e83241e901f43ce4437117b0e3dce612bfb))
* **AppShell:** wire up &lt;bold/&gt; control hint for labels ([#2154](https://github.com/textadventures/quest/issues/2154)) ([923a517](https://github.com/textadventures/quest/commit/923a517fe3c4756f40725ef5f22ff7f5d027f1e5))
* **AppShell:** wire up &lt;colour&gt; control hint for script textboxes ([#2156](https://github.com/textadventures/quest/issues/2156)) ([36cd0cc](https://github.com/textadventures/quest/commit/36cd0cca4aabb63da16ece019f2faaf0c2e39497))
* **AppShell:** wire up &lt;freetext/&gt; control hint for dropdowns ([#2147](https://github.com/textadventures/quest/issues/2147)) ([f18d327](https://github.com/textadventures/quest/commit/f18d327ab8232bb8ac20bd5bd7cc5305fdb2b551))
* **AppShell:** wire up &lt;minimum&gt;/&lt;maximum&gt;/&lt;increment&gt; control hints ([#2148](https://github.com/textadventures/quest/issues/2148)) ([f12b8fe](https://github.com/textadventures/quest/commit/f12b8fe403d763baf67819f80e480af77721e25f))
* **AppShell:** wire up &lt;nullable/&gt; control hint ([#2149](https://github.com/textadventures/quest/issues/2149)) ([f82ca3d](https://github.com/textadventures/quest/commit/f82ca3d10985218b827b9e521e15eef200f51874))
* **AppShell:** wire up &lt;width/&gt; control hint to the frontend ([#2150](https://github.com/textadventures/quest/issues/2150)) ([c018a96](https://github.com/textadventures/quest/commit/c018a966a727a5511f3661e47392ef9c91d87d21))
* **Engine:** remove no-op RequestSpeak function ([#2146](https://github.com/textadventures/quest/issues/2146)) ([d430a68](https://github.com/textadventures/quest/commit/d430a68865d936265c7af4913538cf4cbd88a43b))
* **WasmEditor:** convert richtext newlines to &lt;br/&gt; on save, and back on load ([#2165](https://github.com/textadventures/quest/issues/2165)) ([ca4875a](https://github.com/textadventures/quest/commit/ca4875ab056630bae36f2e6c4e5d1f9d74506462))

## [6.0.0-beta.55](https://github.com/textadventures/quest/compare/v6.0.0-beta.54...v6.0.0-beta.55) (2026-08-24)


### Features

* **AppShell:** announce save status and add editor landmarks ([#2141](https://github.com/textadventures/quest/issues/2141)) ([994a229](https://github.com/textadventures/quest/commit/994a229bbeaf685d0203f1963df86c0723c2f735))
* **AppShell:** IntelliSense-style autocomplete for the script editor ([#2129](https://github.com/textadventures/quest/issues/2129)) ([6ec1745](https://github.com/textadventures/quest/commit/6ec174584099a3bfba28214cab696b20bdd2ba31))
* **AppShell:** keyboard-operable dropdown menu and icon button labels ([#2139](https://github.com/textadventures/quest/issues/2139)) ([3e0daca](https://github.com/textadventures/quest/commit/3e0dacaccd5212f2f27296f6621e4ad6f53d0c0b))
* **AppShell:** move function folders and add objects/functions in-place ([#2128](https://github.com/textadventures/quest/issues/2128)) ([5be71c4](https://github.com/textadventures/quest/commit/5be71c4bae23349b40a6950ad102b4c6d8653f38))
* **AppShell:** trap and restore focus in modal dialogs ([#2138](https://github.com/textadventures/quest/issues/2138)) ([c2e56c1](https://github.com/textadventures/quest/commit/c2e56c15f00008a2861e8d7805e454dcc99f5c10))
* **Engine:** accessible accordion sidebar panels ([#2136](https://github.com/textadventures/quest/issues/2136)) ([fc6e2c5](https://github.com/textadventures/quest/commit/fc6e2c5b418340a52f28a95a625af05a972262e9))
* **Engine:** keyboard support for the item/verb popup menu ([#2135](https://github.com/textadventures/quest/issues/2135)) ([cde20f6](https://github.com/textadventures/quest/commit/cde20f6bae0d4fa26aad6b2e0af635fc5081615e))
* **WasmPlayer:** show Debug options for .aslx played from the Play tab ([#2121](https://github.com/textadventures/quest/issues/2121)) ([3a2fbab](https://github.com/textadventures/quest/commit/3a2fbab875bd62a9a0ed0462555de2944e605ecd))
* **WasmPlayer:** sort the debugger's object list by Name ([#2127](https://github.com/textadventures/quest/issues/2127)) ([2020e15](https://github.com/textadventures/quest/commit/2020e156af54eb97bd7867ce8edba5cb88ac5751))


### Bug Fixes

* **AppShell:** accept .xml extension for included libraries ([#2123](https://github.com/textadventures/quest/issues/2123)) ([5737ecb](https://github.com/textadventures/quest/commit/5737ecbbb55c8fd5aaf43f9878f78698b1de57a8))
* **AppShell:** dialogs move focus on open so Escape closes them ([#2125](https://github.com/textadventures/quest/issues/2125)) ([e4c62c8](https://github.com/textadventures/quest/commit/e4c62c86026e6ef68f86ff1c7a8c0312dc3f3e91))
* **AppShell:** keep hover-revealed row actions visible to keyboard focus ([#2140](https://github.com/textadventures/quest/issues/2140)) ([dee05d5](https://github.com/textadventures/quest/commit/dee05d53f0340c5adb7567fd5a9ec50d68bd6166))
* **AppShell:** label PropertyEditor fields and announce validation errors ([#2137](https://github.com/textadventures/quest/issues/2137)) ([b3a143b](https://github.com/textadventures/quest/commit/b3a143b0152aba511434c39baf6b0c20f4b67e05))
* **AppShell:** match textarea in code-view e2e round-trip check ([#2117](https://github.com/textadventures/quest/issues/2117)) ([0a20b2f](https://github.com/textadventures/quest/commit/0a20b2f2549e7d52b4a57f58eedcca35b4274895))
* **AppShell:** script editor controls reclaim width on touch ([#2122](https://github.com/textadventures/quest/issues/2122)) ([e987e1a](https://github.com/textadventures/quest/commit/e987e1a3e45b23dc097c5d05b2eed5458ddb1775))
* **Engine:** announce game output and label controls for screen readers ([#2134](https://github.com/textadventures/quest/issues/2134)) ([22d2019](https://github.com/textadventures/quest/commit/22d20191ad5798093aa6e088161720f5ff0de4dc))
* **Engine:** announce the actual message in msgbox-family dialogs ([#2142](https://github.com/textadventures/quest/issues/2142)) ([58bd274](https://github.com/textadventures/quest/commit/58bd274f63b1076232d6eaecda004152009cdccf))
* **Engine:** make transcript viewer message translatable ([#2120](https://github.com/textadventures/quest/issues/2120)) ([58401b4](https://github.com/textadventures/quest/commit/58401b43b15b3ed756283b04cf721369169de850))
* support running multiple dev.sh instances concurrently ([#2130](https://github.com/textadventures/quest/issues/2130)) ([c135257](https://github.com/textadventures/quest/commit/c13525788520e158c7a362da01bc06d0fefb7b2b))

## [6.0.0-beta.54](https://github.com/textadventures/quest/compare/v6.0.0-beta.53...v6.0.0-beta.54) (2026-08-22)


### Features

* **AppShell:** default-to-code-view setting, taller attribute value box ([#2112](https://github.com/textadventures/quest/issues/2112)) ([932c590](https://github.com/textadventures/quest/commit/932c590061e14d4599f50d7f4ecd98e854ae17cf))
* **AppShell:** group library-origin elements by source file in editor tree ([#2113](https://github.com/textadventures/quest/issues/2113)) ([cfb74f4](https://github.com/textadventures/quest/commit/cfb74f40823bda2b260c1eed26788896b119b8e8))
* **AppShell:** let authors group Functions into user-named folders ([#2114](https://github.com/textadventures/quest/issues/2114)) ([091bcad](https://github.com/textadventures/quest/commit/091bcada7411736e0b08c51a07b906a746331371))
* **Engine:** add "require all keys" toggle for lockable containers ([#2092](https://github.com/textadventures/quest/issues/2092)) ([9c64f28](https://github.com/textadventures/quest/commit/9c64f282c689e5c106317e4f514fc29219d0e591))
* **Engine:** AddPageLink/RemovePageLink for Text Adventure games ([#2105](https://github.com/textadventures/quest/issues/2105)) ([d5549ee](https://github.com/textadventures/quest/commit/d5549ee4c5785bcfd4e2cba7abfa9edf2a73db3c))


### Bug Fixes

* **AppShell:** add rename support to ScriptDictionaryEditor ([#2091](https://github.com/textadventures/quest/issues/2091)) ([039a760](https://github.com/textadventures/quest/commit/039a760bd38cb91e95feb13cd5895308bc8055d8))
* **AppShell:** honor multiline/expand script control hints, auto-size code view ([#2115](https://github.com/textadventures/quest/issues/2115)) ([e9f26fb](https://github.com/textadventures/quest/commit/e9f26fbf7d9a3a3b3a47001468d9c9c459699765))
* **AppShell:** refresh code view when switching commands in editor ([#2111](https://github.com/textadventures/quest/issues/2111)) ([2086ca8](https://github.com/textadventures/quest/commit/2086ca8e04292813aa542eaa46e2bb76385811c5))
* **AppShell:** render Switch command's Cases editor in ScriptEditor ([#2090](https://github.com/textadventures/quest/issues/2090)) ([1141a8a](https://github.com/textadventures/quest/commit/1141a8a4902163f885f9fcb559e2dc9ba683ab12))
* **Engine:** make the 'in' operator work on dictionaries ([#2110](https://github.com/textadventures/quest/issues/2110)) ([56ec22c](https://github.com/textadventures/quest/commit/56ec22c6416aa80674078586042918009e8e513a))
* **Engine:** remove Vimeo support entirely, keep runtime playback for existing games ([#2106](https://github.com/textadventures/quest/issues/2106)) ([6f067f1](https://github.com/textadventures/quest/commit/6f067f137fe1ddd7fea7cb69dd227c9022edc7a3))
* **PlayerCore:** restore WriteToLog as a no-op ([#2107](https://github.com/textadventures/quest/issues/2107)) ([2135ae5](https://github.com/textadventures/quest/commit/2135ae5696aef86d174a86e66a6d689c3bc54db0))

## [6.0.0-beta.53](https://github.com/textadventures/quest/compare/v6.0.0-beta.52...v6.0.0-beta.53) (2026-08-16)


### Features

* **AppShell:** add collapsible code sections and autocompletion to CodeMirror editors ([#2082](https://github.com/textadventures/quest/issues/2082)) ([a2103bb](https://github.com/textadventures/quest/commit/a2103bb856f004e1b2060d9a5dede3260a985557))
* **AppShell:** add Light/Dark/Match system theme toggle to settings ([#2077](https://github.com/textadventures/quest/issues/2077)) ([3e12c6a](https://github.com/textadventures/quest/commit/3e12c6ac08108486a0b5134582c55021aaad2162))
* **AppShell:** collapsed-by-default game tree with per-game expansion state, expand/collapse-all and move up/down ([#2085](https://github.com/textadventures/quest/issues/2085)) ([af83647](https://github.com/textadventures/quest/commit/af83647bcc9785ff256f12243977fe5cb6c7a56e))
* **AppShell:** edit Included Library contents from the tree editor ([#2063](https://github.com/textadventures/quest/issues/2063)) ([6a90251](https://github.com/textadventures/quest/commit/6a902519ed3645cb411a67f53ff35666c35336eb))
* **AppShell:** fall back to Safe Mode raw XML editor when a game fails to load ([#2076](https://github.com/textadventures/quest/issues/2076)) ([5d72d50](https://github.com/textadventures/quest/commit/5d72d50fadd2f7057583c64bef235e3190d79cfa))


### Bug Fixes

* **AppShell:** render Command Pattern and Use/Give per-object controls ([#2086](https://github.com/textadventures/quest/issues/2086)) ([2f49d1c](https://github.com/textadventures/quest/commit/2f49d1cacfa51b172293ae98fb82c73b1ec90083))
* **AppShell:** show script selection checkboxes in nested blocks ([#2060](https://github.com/textadventures/quest/issues/2060)) ([dcf6a92](https://github.com/textadventures/quest/commit/dcf6a927098274f8f1d1a23a53649fb42954e3a8))
* **AppShell:** use Lucide icon for non-image assets ([#2078](https://github.com/textadventures/quest/issues/2078)) ([0368c38](https://github.com/textadventures/quest/commit/0368c385f4392cacff20d849ebb7ee587c14764c))
* **ElectronApp:** wire transcript preload into editor Preview popup ([#2084](https://github.com/textadventures/quest/issues/2084)) ([2dfca49](https://github.com/textadventures/quest/commit/2dfca49336419be8048c4537640aeee31b3ef4da))
* **Engine:** restore exit grid offset X/Y editor controls ([#2067](https://github.com/textadventures/quest/issues/2067)) ([12c2c2a](https://github.com/textadventures/quest/commit/12c2c2ab19dae1b2a1ce6091f5eb229774d33878))
* expand collapsed game tree nodes in e2e verbs-editor test ([#2087](https://github.com/textadventures/quest/issues/2087)) ([e8f3bf1](https://github.com/textadventures/quest/commit/e8f3bf1276581698cf4f02f05f9fb60c0ff28398))
* stop e2e unsaved-close test failing on temp-dir cleanup race ([#2083](https://github.com/textadventures/quest/issues/2083)) ([a8ccb77](https://github.com/textadventures/quest/commit/a8ccb77f00436d18483fa206a659a3a6abbe49cd))
* **WasmPlayer:** keep save-slot titles at the dialog's base font size ([#2079](https://github.com/textadventures/quest/issues/2079)) ([1198b4e](https://github.com/textadventures/quest/commit/1198b4e9fe711ee74b954f3551da00dfc2c190da))
* **WasmPlayer:** surface game-load errors on the start screen instead of hanging ([#2062](https://github.com/textadventures/quest/issues/2062)) ([71b4175](https://github.com/textadventures/quest/commit/71b41752686b1f35a7bce34434d4886fe472584f))

## [6.0.0-beta.52](https://github.com/textadventures/quest/compare/v6.0.0-beta.51...v6.0.0-beta.52) (2026-08-12)


### Features

* **AppShell:** add Page support to the Objects tab ([#2058](https://github.com/textadventures/quest/issues/2058)) ([7a95f9f](https://github.com/textadventures/quest/commit/7a95f9f09f6faebd4f98f3afcf7d02c1a89c9d49))
* **AppShell:** add tree node icons, collapse s_-prefixed icon indirection ([#2054](https://github.com/textadventures/quest/issues/2054)) ([271f6fc](https://github.com/textadventures/quest/commit/271f6fcf88e3e9df404bbaab6a378f5792214929))
* **Engine:** add Text Adventure dialogue pages (Pages) ([#2053](https://github.com/textadventures/quest/issues/2053)) ([9aaddf0](https://github.com/textadventures/quest/commit/9aaddf0b85af367b5927303abf9e7ea51646922e))
* translate the Save/Load dialog via per-language .aslx templates ([#2050](https://github.com/textadventures/quest/issues/2050)) ([1c6ffc0](https://github.com/textadventures/quest/commit/1c6ffc0128c9ae2612d170b676d0622d3ae8b1e6))
* **WasmPlayer:** port TranscriptViewer to WasmPlayer, fix Electron access ([#2046](https://github.com/textadventures/quest/issues/2046)) ([00e4b97](https://github.com/textadventures/quest/commit/00e4b97a9b887adbfb4ea34b3aef05d1d9fac8b5))


### Bug Fixes

* **AppShell:** give the player object its own tree icon ([#2057](https://github.com/textadventures/quest/issues/2057)) ([aac6b75](https://github.com/textadventures/quest/commit/aac6b75de0339306e6f69a8cf4a19cc59b289335))
* **AppShell:** show Paste on nested Add script buttons, fix if/then layout ([#2044](https://github.com/textadventures/quest/issues/2044)) ([dd9d823](https://github.com/textadventures/quest/commit/dd9d823ff1088745ddd49f833bc27febfe7869ee))
* **AppShell:** source Script Adder shortcut labels from .aslx common field ([#2045](https://github.com/textadventures/quest/issues/2045)) ([30c62f8](https://github.com/textadventures/quest/commit/30c62f8365007ea23641d2a452e6036b641a1883))
* **AppShell:** stop brief error flash when opening a game from server ([#2039](https://github.com/textadventures/quest/issues/2039)) ([098d4cc](https://github.com/textadventures/quest/commit/098d4cc2c0a64323a10a4bb5e2beb0af68e18b46))
* **AppShell:** stop import loading spinner from dropping early ([#2042](https://github.com/textadventures/quest/issues/2042)) ([9898f45](https://github.com/textadventures/quest/commit/9898f450e3b7b548de5c0c47f8504678c32f0067))
* **AppShell:** trim superfluous clause from download draft tooltip ([#2043](https://github.com/textadventures/quest/issues/2043)) ([9f15c2f](https://github.com/textadventures/quest/commit/9f15c2f7adc0f64b1777d07f2fe9675c480f9218))
* **EditorCore:** exclude dialogue Pages from object/room pickers ([#2056](https://github.com/textadventures/quest/issues/2056)) ([a8d8549](https://github.com/textadventures/quest/commit/a8d854910b71b6ce5c3b22f7ee2e5473459f0b93))
* **EditorCore:** initialize Text field on new Dynamic Templates ([#2055](https://github.com/textadventures/quest/issues/2055)) ([9a955cf](https://github.com/textadventures/quest/commit/9a955cfbeec43811e9490c63b1b7309e802bdf3b))
* **ElectronApp:** move transcripts and game saves off origin-scoped browser storage ([#2047](https://github.com/textadventures/quest/issues/2047)) ([4dc3988](https://github.com/textadventures/quest/commit/4dc3988aaf12b5904f8d3c2f95e577e267176ff1))
* **ElectronApp:** persist UI language setting across relaunches ([#2037](https://github.com/textadventures/quest/issues/2037)) ([6a11394](https://github.com/textadventures/quest/commit/6a1139461622a304e6bfe9ce29e286fd14ebc56c))
* **Engine:** correct Spanish Scripts tab translations ([#2049](https://github.com/textadventures/quest/issues/2049)) ([98a5355](https://github.com/textadventures/quest/commit/98a5355ba17bc6ee67b853bd8a9cdd26a60cbdc2))
* repair three e2e tests broken by stale locators and a load race ([#2051](https://github.com/textadventures/quest/issues/2051)) ([e244ac9](https://github.com/textadventures/quest/commit/e244ac9fca54241be534e0c65978c75c6381db49))
* **WasmPlayer:** resolve custom Included Library content in Preview/Play ([#2041](https://github.com/textadventures/quest/issues/2041)) ([54ff5b5](https://github.com/textadventures/quest/commit/54ff5b55f07bf263c282ca21075145f82292adee))

## [6.0.0-beta.51](https://github.com/textadventures/quest/compare/v6.0.0-beta.50...v6.0.0-beta.51) (2026-08-11)


### Features

* add German gamebook template and editable language field ([#2032](https://github.com/textadventures/quest/issues/2032)) ([e01ae97](https://github.com/textadventures/quest/commit/e01ae97664c82e8bb563cfb07af1417a80c0a270))
* add i18n gap-detection tooling and language registry ([#2034](https://github.com/textadventures/quest/issues/2034)) ([97b00b3](https://github.com/textadventures/quest/commit/97b00b3407165cf421ac25c307e2a495172e80d3))
* **AppShell:** add complete German translation ([#2030](https://github.com/textadventures/quest/issues/2030)) ([90ebe2c](https://github.com/textadventures/quest/commit/90ebe2cfc6b8cb93b448b15891f570d6c0335037))
* **AppShell:** add i18n infrastructure ([#2024](https://github.com/textadventures/quest/issues/2024)) ([45fe8b1](https://github.com/textadventures/quest/commit/45fe8b15991b2d27e6c6add310f1eb3a0e75fcdb))
* bring Spanish to full 3-layer parity ([#2035](https://github.com/textadventures/quest/issues/2035)) ([d6f0abe](https://github.com/textadventures/quest/commit/d6f0abe676bb5ca6f4f3503a03d0e3cae2203965))
* **ElectronApp:** reveal recent files in Finder, detect external file changes ([#2020](https://github.com/textadventures/quest/issues/2020)) ([921ba45](https://github.com/textadventures/quest/commit/921ba45c27449e6ead56bddb1c065dbde5a7ee4f))


### Bug Fixes

* **AppShell:** hide library files when opening, repair missing gameid on import ([#2022](https://github.com/textadventures/quest/issues/2022)) ([d0012ca](https://github.com/textadventures/quest/commit/d0012ca964f4a07316cdd8610c049807b4f788fc))
* **AppShell:** resolve custom Included Library content on reload ([#2017](https://github.com/textadventures/quest/issues/2017)) ([49fb9ae](https://github.com/textadventures/quest/commit/49fb9aeea9fc7ae6b04ab70c93d68db34bb3385b))
* **AppShell:** resolve Included Library content for Electron and FSA folders ([#2021](https://github.com/textadventures/quest/issues/2021)) ([865ce1a](https://github.com/textadventures/quest/commit/865ce1a47fff68b03aa08e22030fd94e56c95119))
* **AppShell:** show a reload banner when an Included Library changes ([#2019](https://github.com/textadventures/quest/issues/2019)) ([7d5ec65](https://github.com/textadventures/quest/commit/7d5ec6544436984238a202f32c09023de23b21af))
* **AppShell:** Spanish gamebook template, locale capitalization, picker labels ([#2036](https://github.com/textadventures/quest/issues/2036)) ([a3b83d2](https://github.com/textadventures/quest/commit/a3b83d24171ea4c65e7b8bd778d9b3e477c7fb2b))
* **AppShell:** translate remaining strings and fix Create-tab button overflow ([#2031](https://github.com/textadventures/quest/issues/2031)) ([aa620d4](https://github.com/textadventures/quest/commit/aa620d4bb8ef85f4ec98737836de53f403d825f5))
* **Engine:** don't crash on a duplicate key in a simple dictionary attribute ([#2018](https://github.com/textadventures/quest/issues/2018)) ([80c64e9](https://github.com/textadventures/quest/commit/80c64e93af305f5cb64e8c9d46339ab8ad5a6dc8))
* **Engine:** use consistent Du register across German translations ([#2033](https://github.com/textadventures/quest/issues/2033)) ([7851024](https://github.com/textadventures/quest/commit/78510248e658b75329ef7ac8281dd39942f4cd7d))
* flatten native input chrome and tighten tree filter icon spacing ([#2023](https://github.com/textadventures/quest/issues/2023)) ([d371869](https://github.com/textadventures/quest/commit/d37186949e5a9ad2157a824ad1904ad1dde49156))
* **WasmPlayer:** pass --tag latest to npm publish ([#2014](https://github.com/textadventures/quest/issues/2014)) ([a93f483](https://github.com/textadventures/quest/commit/a93f4834e9e33d72e61e6682aac5a2e4997375eb))

## [6.0.0-beta.50](https://github.com/textadventures/quest/compare/v6.0.0-beta.49...v6.0.0-beta.50) (2026-08-09)


### Features

* **AppShell:** add Included Library upload flow, sync asset/element deletes ([#2001](https://github.com/textadventures/quest/issues/2001)) ([9b3d0c0](https://github.com/textadventures/quest/commit/9b3d0c0cf801413cdcf37fe4691b102a7855f975))
* **AppShell:** match Play tab to textadventures.co.uk's catalog/search/gamebook API ([#2003](https://github.com/textadventures/quest/issues/2003)) ([dfdeeb5](https://github.com/textadventures/quest/commit/dfdeeb57674b758b8422523026f4a13361ed69de))
* **AppShell:** show cached cover art for local Play tab recents ([#2005](https://github.com/textadventures/quest/issues/2005)) ([91e1497](https://github.com/textadventures/quest/commit/91e149773c1a1d7cd06a5aece0c274d2ea9253e1))
* **AppShell:** unify Recently Played across catalog and local files ([#2004](https://github.com/textadventures/quest/issues/2004)) ([5e5b2c3](https://github.com/textadventures/quest/commit/5e5b2c3cd8ef64fa3e2ff5800a3a5bda9e0dd9dc))
* **Engine:** introduce WorldModelVersion 600, restore sync script support ([#2007](https://github.com/textadventures/quest/issues/2007)) ([44669ec](https://github.com/textadventures/quest/commit/44669ece57fc0711876e35a19f1f168aecae66d1))
* **WasmPlayer:** implement single-file, CDN-linked game export ([#2012](https://github.com/textadventures/quest/issues/2012)) ([b9bc2ed](https://github.com/textadventures/quest/commit/b9bc2eda224d596fcf923e06b897a0b8f42736e0))


### Bug Fixes

* fix two unrelated e2e test flakes found in a manual run ([#2013](https://github.com/textadventures/quest/issues/2013)) ([9421df9](https://github.com/textadventures/quest/commit/9421df97fe80de655f2562922a6d455514b01865))
* **PlayerCore:** disable autocapitalize on game command input ([#2008](https://github.com/textadventures/quest/issues/2008)) ([8399691](https://github.com/textadventures/quest/commit/839969112f2b8bc032b0983ac27688e47852a883))
* **PlayerCore:** fix output auto-scroll stutter and picture-frame occlusion ([#2009](https://github.com/textadventures/quest/issues/2009)) ([33ce1a5](https://github.com/textadventures/quest/commit/33ce1a5ddca02ec1aab93dd1d06cd82e43756e8b))

## [6.0.0-beta.49](https://github.com/textadventures/quest/compare/v6.0.0-beta.48...v6.0.0-beta.49) (2026-08-07)


### Features

* **AppShell:** add Call function to the Script Adder ([#1991](https://github.com/textadventures/quest/issues/1991)) ([03ebd7d](https://github.com/textadventures/quest/commit/03ebd7d38f3623c0ba8ec4c89c2dd7b54599ff91))
* **AppShell:** improve Call function picker UX ([#1992](https://github.com/textadventures/quest/issues/1992)) ([dc98eef](https://github.com/textadventures/quest/commit/dc98eef0bf91a9cdcaff7c2128806258dd0cb154))


### Bug Fixes

* **AppShell:** correct console banner text and version on play.questviva.com ([#1995](https://github.com/textadventures/quest/issues/1995)) ([15afa91](https://github.com/textadventures/quest/commit/15afa91d8177f97ccac4e83b165b632739622fb8))
* **AppShell:** fix editor bugs and rework the JavaScript element add flow ([#1996](https://github.com/textadventures/quest/issues/1996)) ([5069164](https://github.com/textadventures/quest/commit/50691648f138dac52d4a2dd80247dc56f41732a8))
* **AppShell:** protect built-in libraries from deletion and improve load-error handling ([#1997](https://github.com/textadventures/quest/issues/1997)) ([4f282d2](https://github.com/textadventures/quest/commit/4f282d232d4e832d02207e9f9e96857006a0a785))
* **Engine:** defer FinishTurn across a wait for pre-v580 games ([#1994](https://github.com/textadventures/quest/issues/1994)) ([b24dcbd](https://github.com/textadventures/quest/commit/b24dcbdce77e20853518ff39886fcc6bf69012f5))
* **Engine:** gate changed&lt;attr&gt; dispatch on an actual value change ([#1993](https://github.com/textadventures/quest/issues/1993)) ([d21c316](https://github.com/textadventures/quest/commit/d21c316b94d05eba9699ca813779db07a50bead3))
* fix CI-only flakes found running the newly-wired e2e suite ([#1978](https://github.com/textadventures/quest/issues/1978)) ([1c3b9ae](https://github.com/textadventures/quest/commit/1c3b9ae785209dd78c835e603fd09bfde994b685))
* on-ready queue draining + WasmPlayer JS-call flush timing for recursive get-input loops ([#1980](https://github.com/textadventures/quest/issues/1980)) ([13a353a](https://github.com/textadventures/quest/commit/13a353ac4bad55cfd6cb6888012ce43c4fb909b2))

## [6.0.0-beta.48](https://github.com/textadventures/quest/compare/v6.0.0-beta.47...v6.0.0-beta.48) (2026-08-01)


### Features

* **AppShell:** add object/function insert helper for expression fields ([#1973](https://github.com/textadventures/quest/issues/1973)) ([4c10bfc](https://github.com/textadventures/quest/commit/4c10bfc889c12ff786ae86dd6df93f9eb93ba1fa))


### Bug Fixes

* **AppShell:** fix web fonts, verb pattern default, and turn scripts list ([#1972](https://github.com/textadventures/quest/issues/1972)) ([7e10c9e](https://github.com/textadventures/quest/commit/7e10c9e25600f80bc0c22f941870ba084db1bf99))
* **AppShell:** make textadventures.co.uk editor open-only, no create ([#1971](https://github.com/textadventures/quest/issues/1971)) ([221754f](https://github.com/textadventures/quest/commit/221754f7d12c64b95fb008e9148efb7fca0e5c92))
* **AppShell:** suppress stale svelte-check warning, fail CI on future ones ([#1970](https://github.com/textadventures/quest/issues/1970)) ([3c6edf9](https://github.com/textadventures/quest/commit/3c6edf9cff9ea94409f9fa767f1a2d544dda2050))
* **Engine:** request the next timer tick only after Tick() fully completes ([#1976](https://github.com/textadventures/quest/issues/1976)) ([ede13cb](https://github.com/textadventures/quest/commit/ede13cb2f264cde9fb524bd9a8ca14e1c9e135eb))
* fix editor keyboard shortcuts and unsaved-close dialog freeze ([#1968](https://github.com/textadventures/quest/issues/1968)) ([bd15a74](https://github.com/textadventures/quest/commit/bd15a7451c7feb3913ef7a426cb2f6642cf4cd50))
* **WasmPlayer:** batch JS.* script calls instead of painting per call ([#1975](https://github.com/textadventures/quest/issues/1975)) ([2f49f03](https://github.com/textadventures/quest/commit/2f49f03e0eac4ba859ada336516e5dca84948bb2))
* wire all tests/e2e/*.mjs scripts into e2e.yml, fix drift found along the way ([#1977](https://github.com/textadventures/quest/issues/1977)) ([df177e0](https://github.com/textadventures/quest/commit/df177e0c81b8689476579a7fdcd26110d494b93f))

## [6.0.0-beta.47](https://github.com/textadventures/quest/compare/v6.0.0-beta.46...v6.0.0-beta.47) (2026-07-30)


### Features

* add walkthrough recording and playback to the editor ([#1966](https://github.com/textadventures/quest/issues/1966)) ([6ce82e7](https://github.com/textadventures/quest/commit/6ce82e7ffc0636dbe9b4b7b57feba445ebb59052))
* **AppShell:** add Back/Forward tree navigation history ([#1964](https://github.com/textadventures/quest/issues/1964)) ([934fd8d](https://github.com/textadventures/quest/commit/934fd8d2cbfcc0e0e652296cdc4900587b8bfb31))
* **AppShell:** add Code View with syntax highlighting for scripts and raw XML ([#1958](https://github.com/textadventures/quest/issues/1958)) ([ab0acc6](https://github.com/textadventures/quest/commit/ab0acc6036c658d218fe5b93dffe8a0bccf0d60d))
* **AppShell:** add Show Library Elements toggle to editor tree ([#1961](https://github.com/textadventures/quest/issues/1961)) ([b77467f](https://github.com/textadventures/quest/commit/b77467fc69b120147eb45be37c55eb5969c28632))
* **AppShell:** redesign rich text toolbar as icons + grouped Insert menu ([#1967](https://github.com/textadventures/quest/issues/1967)) ([ae33774](https://github.com/textadventures/quest/commit/ae33774be800ddba737ee469904ae4619f82319c))
* **WasmPlayer:** responsive, non-modal Debugger dialog that stays in sync while playing ([#1965](https://github.com/textadventures/quest/issues/1965)) ([c89f663](https://github.com/textadventures/quest/commit/c89f663b3b95aba9cc97fb3505b28aec0240ad01))


### Bug Fixes

* **AppShell:** correct Inventory take/drop editor and Attributes editor gaps ([#1960](https://github.com/textadventures/quest/issues/1960)) ([24a1eab](https://github.com/textadventures/quest/commit/24a1eab9af48c3161edf7f32242f1bfb8638b28b))
* **AppShell:** replace invalid text-surface-400-500/500-400 utilities ([#1962](https://github.com/textadventures/quest/issues/1962)) ([7b40e3e](https://github.com/textadventures/quest/commit/7b40e3e2efe4bf998d0db3a89b37f2bd303f82ea))
* **AppShell:** wire up the gamebook page Options link editor ([#1957](https://github.com/textadventures/quest/issues/1957)) ([6c97f4a](https://github.com/textadventures/quest/commit/6c97f4abc94fce8281e8aacd76275a8132804359))
* **Engine:** shorten Status Attributes editor prompts to fit the UI ([#1963](https://github.com/textadventures/quest/issues/1963)) ([62c3f82](https://github.com/textadventures/quest/commit/62c3f821fecb75aa74cb05401787aacce7024d43))

## [6.0.0-beta.46](https://github.com/textadventures/quest/compare/v6.0.0-beta.45...v6.0.0-beta.46) (2026-07-28)


### Features

* **AppShell:** add move/cut/copy/paste for tree elements ([#1955](https://github.com/textadventures/quest/issues/1955)) ([51a8ebf](https://github.com/textadventures/quest/commit/51a8ebf594671eb280b0296ed5f5079ec2348121))
* **ElectronApp:** clean up native Edit/View menus, reserve DevTools for Player windows ([#1944](https://github.com/textadventures/quest/issues/1944)) ([fa7378e](https://github.com/textadventures/quest/commit/fa7378e6f31ef26057f4a7cf6e729de26d5c6bf0))


### Bug Fixes

* **AppShell:** add spacing above Advanced section in property editor ([#1946](https://github.com/textadventures/quest/issues/1946)) ([af5474d](https://github.com/textadventures/quest/commit/af5474d3f154fdf3c3deeaa71c179deea961be2e))
* **AppShell:** fix invisible text in modals in dark mode ([#1953](https://github.com/textadventures/quest/issues/1953)) ([3b1f296](https://github.com/textadventures/quest/commit/3b1f2964463d129ddba6002454979a892343258e))
* **AppShell:** stop file-upload picker overflowing on mobile ([#1942](https://github.com/textadventures/quest/issues/1942)) ([197f665](https://github.com/textadventures/quest/commit/197f665db29415b65bcc53a69132b26593f4b044))
* **PlayerCore:** cap map panel width to game width when panes are hidden ([#1954](https://github.com/textadventures/quest/issues/1954)) ([14551f8](https://github.com/textadventures/quest/commit/14551f884b5a18e9931a9bd67719a8469a6a62a3))
* **PlayerCore:** stop ShowMenu dialog throwing when no option is manually clicked ([#1951](https://github.com/textadventures/quest/issues/1951)) ([5f523fe](https://github.com/textadventures/quest/commit/5f523fe1355e3935b101908d444e7b772c8eec1c))
* **WasmPlayer:** default Save to disabled, only enable once a turn genuinely finishes ([#1950](https://github.com/textadventures/quest/issues/1950)) ([f81fe8f](https://github.com/textadventures/quest/commit/f81fe8f302079bba080c57ae7085c98097ba7df3))
* **WasmPlayer:** disable Save while a wait()/get input() prompt is pending ([#1945](https://github.com/textadventures/quest/issues/1945)) ([ddeea26](https://github.com/textadventures/quest/commit/ddeea260307cb7441081cdbf57167261c38490b8))

## [6.0.0-beta.45](https://github.com/textadventures/quest/compare/v6.0.0-beta.44...v6.0.0-beta.45) (2026-07-26)


### Features

* **AppShell:** demote advanced categories in the script adder ([#1936](https://github.com/textadventures/quest/issues/1936)) ([98bad1a](https://github.com/textadventures/quest/commit/98bad1aa561151b0554d0b6ee74618005a209ad7))
* **AppShell:** fold advanced controls into a collapsed expander ([#1934](https://github.com/textadventures/quest/issues/1934)) ([dd42925](https://github.com/textadventures/quest/commit/dd42925e3130712450852dee8471177885fada38))
* **AppShell:** hide empty advanced tree categories ([#1935](https://github.com/textadventures/quest/issues/1935)) ([63212d1](https://github.com/textadventures/quest/commit/63212d192027945bb3cd91b0436fbe34778c4ce3))
* **AppShell:** move rare element adders into the Advanced tree node ([#1939](https://github.com/textadventures/quest/issues/1939)) ([abe98bd](https://github.com/textadventures/quest/commit/abe98bdfba2cb9cd27fe3bfe31fc5453d3bade8e))
* **AppShell:** responsive layout for phone/tablet screens ([#1932](https://github.com/textadventures/quest/issues/1932)) ([fab44dd](https://github.com/textadventures/quest/commit/fab44ddc86c4c9eed9e1eec90438ee3ce3da3e9f))
* **AppShell:** support Gamebook mode in the editor ([#1940](https://github.com/textadventures/quest/issues/1940)) ([7f0d9b7](https://github.com/textadventures/quest/commit/7f0d9b7bed21ed53010efe52ba906d748c51bad3))
* **Engine:** revise advanced-flag metadata after progressive disclosure audit ([#1937](https://github.com/textadventures/quest/issues/1937)) ([7a66dae](https://github.com/textadventures/quest/commit/7a66daed1f4ea49fda3e2a25f739260c67681e13))


### Bug Fixes

* **AppShell:** reset script command scroll on category switch ([#1938](https://github.com/textadventures/quest/issues/1938)) ([8670bbb](https://github.com/textadventures/quest/commit/8670bbb810743a8a37c79f5e1ba08ce624ae9670))
* **AppShell:** update stale empty-advanced-categories e2e test ([#1941](https://github.com/textadventures/quest/issues/1941)) ([faf24ad](https://github.com/textadventures/quest/commit/faf24adaec6c048478393317b35eed603a3d6c63))

## [6.0.0-beta.44](https://github.com/textadventures/quest/compare/v6.0.0-beta.43...v6.0.0-beta.44) (2026-07-23)


### Features

* **AppShell:** add filter textbox and keyboard nav to the script command adder ([#1930](https://github.com/textadventures/quest/issues/1930)) ([4bc97b2](https://github.com/textadventures/quest/commit/4bc97b2ae7e3e461e1bb04aaa6f7c4ea8dcd61a8))
* **AppShell:** add filter textbox to the elements tree ([#1929](https://github.com/textadventures/quest/issues/1929)) ([ffc9b51](https://github.com/textadventures/quest/commit/ffc9b51c91cf3427d422163ba394c148cc9b1ade))
* **AppShell:** add object Verbs editor tab ([#1922](https://github.com/textadventures/quest/issues/1922)) ([9544266](https://github.com/textadventures/quest/commit/9544266c0255e67bf9bf82a718383a19bd6acd02))
* **AppShell:** add room Exits editor tab ([#1920](https://github.com/textadventures/quest/issues/1920)) ([5eb09b5](https://github.com/textadventures/quest/commit/5eb09b53806098c10aebab182179bf22b670d450))
* **WasmPlayer:** add a resizable Debugger with attribute override ([#1919](https://github.com/textadventures/quest/issues/1919)) ([3729201](https://github.com/textadventures/quest/commit/3729201901040b41d34e452df45e82ce37347273))


### Bug Fixes

* **AppShell:** hide desktop download link on mobile, fix local editor link ([#1917](https://github.com/textadventures/quest/issues/1917)) ([1146b4f](https://github.com/textadventures/quest/commit/1146b4f88133d8c32aa7c665a845ee22bf3ede2b))
* **AppShell:** list named exits, not objects, in exit-targeted script pickers ([#1927](https://github.com/textadventures/quest/issues/1927)) ([a027890](https://github.com/textadventures/quest/commit/a027890c6478d6ade338a1e08d774db40b69d7f5))
* **AppShell:** surface clearer validation errors when renaming an object ([#1926](https://github.com/textadventures/quest/issues/1926)) ([61aa37f](https://github.com/textadventures/quest/commit/61aa37f029bc5961e9fed70824d63ea1953d2d31))
* bigger Electron preview window, resizable editor tree pane ([#1928](https://github.com/textadventures/quest/issues/1928)) ([c0233c1](https://github.com/textadventures/quest/commit/c0233c1bba661b99d53f221aed6eb96764b5de50))
* **Engine:** always allow creating look-only exits ([#1923](https://github.com/textadventures/quest/issues/1923)) ([f47cddf](https://github.com/textadventures/quest/commit/f47cddfa34703c4b53e78e5d35ecd39f9a5509ad))
* **Engine:** remove "Hide the Save button" game option ([#1925](https://github.com/textadventures/quest/issues/1925)) ([d111239](https://github.com/textadventures/quest/commit/d1112390c2d6593b14b9cdc21e0f2068e3e410ef))
* **Engine:** remove dead "write log to file" feature ([#1924](https://github.com/textadventures/quest/issues/1924)) ([00f4aa8](https://github.com/textadventures/quest/commit/00f4aa8474278eba58c240daf74e8d6cb0b0a001))
* resolve e2e failures across WasmPlayer restart, AppShell autosave, and Electron ([#1931](https://github.com/textadventures/quest/issues/1931)) ([e61d919](https://github.com/textadventures/quest/commit/e61d91989b619c0ae129857814e5ee63a90780e8))

## [6.0.0-beta.43](https://github.com/textadventures/quest/compare/v6.0.0-beta.42...v6.0.0-beta.43) (2026-07-21)


### Features

* add smart desktop-app download links to play.questviva.com and questviva.com ([#1911](https://github.com/textadventures/quest/issues/1911)) ([1bf3746](https://github.com/textadventures/quest/commit/1bf3746b4a2766f979d22671b43ac47c417c7c4f))
* **AppShell:** show a dismissible update banner for the desktop app ([#1904](https://github.com/textadventures/quest/issues/1904)) ([f2ec8fa](https://github.com/textadventures/quest/commit/f2ec8fa37080ee0d800a19f230afff2142a970ca))
* **AppShell:** warn that the editor is in preview on the Create tab ([#1914](https://github.com/textadventures/quest/issues/1914)) ([e48f2ca](https://github.com/textadventures/quest/commit/e48f2ca7510af24f630f1f9af82516713356faf9))
* **ElectronApp:** register file associations for .aslx/.quest/.asl/.cas ([#1907](https://github.com/textadventures/quest/issues/1907)) ([a154c0d](https://github.com/textadventures/quest/commit/a154c0d21b4b6c56a2cce364e892a099628f7908))
* **ElectronApp:** sign and notarize macOS builds in CI ([#1905](https://github.com/textadventures/quest/issues/1905)) ([54b963a](https://github.com/textadventures/quest/commit/54b963a5055e5cd6c710e88c44ecd9f9f388b400))


### Bug Fixes

* **AppShell:** editor toolbar tweaks (Home routing, Discord/GitHub links, autocapitalize) ([#1910](https://github.com/textadventures/quest/issues/1910)) ([46889b6](https://github.com/textadventures/quest/commit/46889b64e9455af1d60a2da0f9abb387d7f7eb3e))
* **ElectronApp:** fix Linux taskbar icon, add .deb alongside AppImage ([#1900](https://github.com/textadventures/quest/issues/1900)) ([15238a3](https://github.com/textadventures/quest/commit/15238a30400726673e05e085dc1edc0afbd46f9f))
* **Engine:** preserve insertion order in OrderedDictionary after remove+add ([#1906](https://github.com/textadventures/quest/issues/1906)) ([d4f3941](https://github.com/textadventures/quest/commit/d4f394100863f5f6d8ebb2ce144f11a6ed9062e9))
* send client info (source/version/platform) on game-load requests ([#1903](https://github.com/textadventures/quest/issues/1903)) ([907c8bd](https://github.com/textadventures/quest/commit/907c8bd07e4392e7dc6072d90525a0743e58567d))
* **WasmPlayer:** stop shipping debug symbols that fetch from raw.githubusercontent.com ([#1902](https://github.com/textadventures/quest/issues/1902)) ([f132bef](https://github.com/textadventures/quest/commit/f132bef3e3fdcc1a3d25840580bdcb484bb498eb))

## [6.0.0-beta.42](https://github.com/textadventures/quest/compare/v6.0.0-beta.41...v6.0.0-beta.42) (2026-07-19)


### Features

* **AppShell:** add a Home button to the editor toolbar ([#1894](https://github.com/textadventures/quest/issues/1894)) ([9660dee](https://github.com/textadventures/quest/commit/9660dee6ccc63f9ca6104f8ea87ac034999e7d29))
* **AppShell:** open a local game file from the Play tab ([#1885](https://github.com/textadventures/quest/issues/1885)) ([967864c](https://github.com/textadventures/quest/commit/967864cdb0a8c3ef947970def8daee20c984ac54))
* **AppShell:** replace emoji icons with Lucide and tidy the editor toolbar ([#1895](https://github.com/textadventures/quest/issues/1895)) ([794f20c](https://github.com/textadventures/quest/commit/794f20cdc726b8b0ff9f66840c777f1c09af5be3))
* **ElectronApp:** one-click local play, unrestricted autoplay, sibling resources ([#1886](https://github.com/textadventures/quest/issues/1886)) ([d94e7bb](https://github.com/textadventures/quest/commit/d94e7bb086e5949724e76b8b89bf12536def5e09))


### Bug Fixes

* **AppShell:** keep Delete button visible but disabled instead of hiding it ([#1899](https://github.com/textadventures/quest/issues/1899)) ([a4fcb29](https://github.com/textadventures/quest/commit/a4fcb29d93b143cea01c45e71fc1c43f26a19fb9))
* **AppShell:** preserve language selection when toggling game type on Create tab ([#1897](https://github.com/textadventures/quest/issues/1897)) ([88e64fc](https://github.com/textadventures/quest/commit/88e64fc7c3e483368d793a8a827bfabac4ece1d1))
* **AppShell:** stabilize the toolbar save-status pill ([#1898](https://github.com/textadventures/quest/issues/1898)) ([0d607c4](https://github.com/textadventures/quest/commit/0d607c4aa1609a7834e8c7fa73bf06bce2448fd1))
* **AppShell:** stop centering the Create tab against the full viewport ([#1893](https://github.com/textadventures/quest/issues/1893)) ([0db7825](https://github.com/textadventures/quest/commit/0db78250d6dbb26922bbe962b4d3aaad00cda158))
* drop WebKit from the e2e OPFS job, Linux WebKit has no OPFS support ([#1889](https://github.com/textadventures/quest/issues/1889)) ([ec582bc](https://github.com/textadventures/quest/commit/ec582bc04be56997742abe0700f885a02418cb6b))
* **ElectronApp:** set BrowserWindow icon on Linux ([#1882](https://github.com/textadventures/quest/issues/1882)) ([7f03a89](https://github.com/textadventures/quest/commit/7f03a89e3018e639ec1ff67433d6691b32d8cacd))
* **ElectronApp:** show a confirm dialog instead of silently blocking window close on unsaved changes ([#1891](https://github.com/textadventures/quest/issues/1891)) ([910f176](https://github.com/textadventures/quest/commit/910f1764c3c88566eff7f4b47acb31afe7d6c83e))
* **ElectronApp:** split editor/play Recent lists, focus window on File menu actions ([#1892](https://github.com/textadventures/quest/issues/1892)) ([9ff1d03](https://github.com/textadventures/quest/commit/9ff1d03e6dcac653cbdc0c1f97378420f0b0b3c0))
* **WasmPlayer:** offer saving for games launched from a local file ([#1896](https://github.com/textadventures/quest/issues/1896)) ([3d5e641](https://github.com/textadventures/quest/commit/3d5e641452f7eb39eadd2b5385ca979560d47298))
* **WasmPlayer:** time out unanswered resource-request handoffs instead of hanging forever ([#1890](https://github.com/textadventures/quest/issues/1890)) ([fad24ab](https://github.com/textadventures/quest/commit/fad24abdbffce91d0218a0de711138bbfb438753))

## [6.0.0-beta.41](https://github.com/textadventures/quest/compare/v6.0.0-beta.40...v6.0.0-beta.41) (2026-07-16)


### Features

* **WebEditor:** add Play/Create home screen ([#1881](https://github.com/textadventures/quest/issues/1881)) ([0a8730d](https://github.com/textadventures/quest/commit/0a8730d22afde5df501643fc30c804d371b9aec2))


### Bug Fixes

* **ElectronApp:** Linux app icon and About panel ([#1880](https://github.com/textadventures/quest/issues/1880)) ([6e35c49](https://github.com/textadventures/quest/commit/6e35c490bfc2026075a483be2b2cf42c16f3cd16))
* **ElectronApp:** skip ad-hoc codesign on non-macOS builds ([#1878](https://github.com/textadventures/quest/issues/1878)) ([e6fd86c](https://github.com/textadventures/quest/commit/e6fd86c458fa5c159148106ac0e8139e1ebc7da9))

## [6.0.0-beta.40](https://github.com/textadventures/quest/compare/v6.0.0-beta.39...v6.0.0-beta.40) (2026-07-15)


### Features

* **ElectronApp:** native menu bar (File/Save/Help) + Linux sandbox fix ([#1868](https://github.com/textadventures/quest/issues/1868)) ([92ce64f](https://github.com/textadventures/quest/commit/92ce64f6cb302cbfcda50d03cb661092739a6cdb))
* **ElectronApp:** new game creates its own folder ([#1873](https://github.com/textadventures/quest/issues/1873)) ([369f098](https://github.com/textadventures/quest/commit/369f098fea55dfca88c919e27ce514336f874191))
* **ElectronApp:** recently opened games list ([#1871](https://github.com/textadventures/quest/issues/1871)) ([2938810](https://github.com/textadventures/quest/commit/29388108cb4ada4dab0435577921a95ae1c3f4f4))
* **WebEditor:** autosave instead of explicit Save button ([#1877](https://github.com/textadventures/quest/issues/1877)) ([39e881b](https://github.com/textadventures/quest/commit/39e881b1af15a826cac3e9903ecf23d7a235786a))
* **WebEditor:** default to OPFS local drafts on all browsers ([#1870](https://github.com/textadventures/quest/issues/1870)) ([d588754](https://github.com/textadventures/quest/commit/d588754703943675474bcaa692beed5cee98fb9f))
* **WebEditor:** Open screen cleanup and backup-reminder banner ([#1876](https://github.com/textadventures/quest/issues/1876)) ([f65c8cf](https://github.com/textadventures/quest/commit/f65c8cf42d6c7d1eb73604c2e761f9d9e8c9d40b))


### Bug Fixes

* **ElectronApp:** arm64 Linux, mac x64 drop, ad-hoc signing ([#1866](https://github.com/textadventures/quest/issues/1866)) ([924fe85](https://github.com/textadventures/quest/commit/924fe856477a6978ef7681e40fba611d7849729d))
* **ElectronApp:** improve app icon legibility at small sizes ([#1874](https://github.com/textadventures/quest/issues/1874)) ([8810042](https://github.com/textadventures/quest/commit/8810042a20ddf89f618f6b21472ce0315e92244e))
* unbound LAUNCH_ARGS under macOS's default bash 3.2 in electron.sh ([#1872](https://github.com/textadventures/quest/issues/1872)) ([8d79377](https://github.com/textadventures/quest/commit/8d79377cf33736d5c1989433a11e514f2906051f))

## [6.0.0-beta.39](https://github.com/textadventures/quest/compare/v6.0.0-beta.38...v6.0.0-beta.39) (2026-07-14)


### Features

* **ElectronApp:** Phase 1 desktop app ([#1865](https://github.com/textadventures/quest/issues/1865)) ([acd6769](https://github.com/textadventures/quest/commit/acd6769c66d36b8bd824601986c9634b9f0f5463))
* **WebEditor:** split local vs server-save UI per deployment domain ([#1862](https://github.com/textadventures/quest/issues/1862)) ([4f5ed69](https://github.com/textadventures/quest/commit/4f5ed69fb42b9da4da4d56f86def8966a6781f9c))


### Bug Fixes

* allow "main" scope in PR title lint ([#1864](https://github.com/textadventures/quest/issues/1864)) ([f127012](https://github.com/textadventures/quest/commit/f127012f96bf8bb66958c8b8ad9a752b970b3f36))

## [6.0.0-beta.38](https://github.com/textadventures/quest/compare/v6.0.0-beta.37...v6.0.0-beta.38) (2026-07-13)


### Bug Fixes

* regenerate WebEditor lockfile and harden CI against lockfile drift ([#1857](https://github.com/textadventures/quest/issues/1857)) ([2b15c8d](https://github.com/textadventures/quest/commit/2b15c8d105e3f9eb21a96a6eee5b7f9de6fd8132))

## [6.0.0-beta.37](https://github.com/textadventures/quest/compare/v6.0.0-beta.36...v6.0.0-beta.37) (2026-07-13)


### Features

* add asset picker UI for WebEditor file controls ([#1853](https://github.com/textadventures/quest/issues/1853)) ([e57a2bf](https://github.com/textadventures/quest/commit/e57a2bf3c064f4afb6626ca99999b244b0b4d87e))
* persist WebEditor local drafts in OPFS for Firefox and Safari ([#1854](https://github.com/textadventures/quest/issues/1854)) ([a0f1c3c](https://github.com/textadventures/quest/commit/a0f1c3ce63ed4cb7fcf8480dbae080fff394eb0e))
* preview server-backed editor games in WasmPlayer instead of WebPlayer ([#1852](https://github.com/textadventures/quest/issues/1852)) ([98192d9](https://github.com/textadventures/quest/commit/98192d974e44b5c74359cc819e9d848d5ffb792f))
* rename WebEditor Export to Backup, implement Publish (.quest packaging) ([#1855](https://github.com/textadventures/quest/issues/1855)) ([a6db9d3](https://github.com/textadventures/quest/commit/a6db9d32abba5f43923c0d851f22a38bfb1e8eaa))


### Bug Fixes

* deploy-play uploads to the release-please-created Release instead of recreating it ([#1850](https://github.com/textadventures/quest/issues/1850)) ([67a6d4b](https://github.com/textadventures/quest/commit/67a6d4bf6f1cda9c19e60c1df450fe0024dd763e))
* keep newest release marked "Latest" despite perpetual-beta prerelease flag ([#1849](https://github.com/textadventures/quest/issues/1849)) ([d322a0a](https://github.com/textadventures/quest/commit/d322a0a654be80fb4b85cb9d06653e62459997b4))

## [6.0.0-beta.36](https://github.com/textadventures/quest/compare/v6.0.0-beta.35...v6.0.0-beta.36) (2026-07-12)


### Bug Fixes

* base .aslx file's own duplicate template names lose to the first, not the last ([#1843](https://github.com/textadventures/quest/issues/1843)) ([4c40f89](https://github.com/textadventures/quest/commit/4c40f89507545ff9572ff9b4fa189fc2043698dc))
* NULL/Null literal fails with "Unknown object or variable" in scripts ([#1845](https://github.com/textadventures/quest/issues/1845)) ([d3192fa](https://github.com/textadventures/quest/commit/d3192fa51a9e64497483a1bddd19400c50088512))
* wedged script session could OOM-crash the shared WebPlayer process ([#1844](https://github.com/textadventures/quest/issues/1844)) ([63e52d0](https://github.com/textadventures/quest/commit/63e52d0ba8b2484a474b6152f297197051fc645e))
