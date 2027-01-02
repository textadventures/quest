---
title: Sound and video
description: Play sound effects and music, loop and stop them, embed a YouTube video or a video file, and cope with browsers that block autoplay
---

You might want a creaking door, a bar of music as the player steps into the throne room, or a video between chapters. Quest Viva has script commands for sound, and one to add a YouTube video. Anything beyond those takes a few lines of HTML.

| You want | Use |
|---|---|
| A sound effect | ["Play a sound"](#playing-a-sound) |
| Music that keeps going | Play a sound with [**Loop**](#looping-and-stopping) set to yes |
| The script to pause until the sound ends | [**Wait for sound to finish**](#waiting-for-a-sound-to-finish) |
| Two sounds at once, or volume control | [Your own `<audio>` tag](#more-than-one-sound-at-a-time) |
| A YouTube video | ["Play YouTube video"](#a-youtube-video) |
| Your own video file | [Your own `<video>` tag](#your-own-video-files) |

## Playing a sound

1. In any script, click **+ Add script**.
2. Select the **Output** category, and then **Play a sound**.

You get a filename box with an **Upload…** button next to it, and two options:

![The Play sound script command, with a filename, a wait option and a loop option](/images/play_a_sound_GUI.jpg)

In code, the two options are the second and third arguments: wait, then loop.

```quest
play sound ("door-creak.mp3", false, false)
```

The box accepts **.mp3**, **.wav** and **.ogg** files. MP3 is the safest choice, because every browser plays it, and the files are small. WAV plays everywhere too, but a WAV file is many times larger for the same sound, which matters because everything that you upload adds to the size of the game. Not every browser plays Ogg, so only use it if you know which browsers your players use.

Sounds are uploaded and packaged just like pictures. See [Adding picture files](/howto/media/pictures#adding-picture-files).

## Waiting for a sound to finish

If you select **Wait for sound to finish before continuing** (the second argument, `true`), the rest of the script waits until the sound ends. The player can't type in the meantime: the command box disappears, and comes back when the sound ends.

```quest
msg ("You put your shoulder to the door.")
play sound ("door-creak.mp3", true, false)
msg ("It gives, and you stumble into the dark.")
```

That's what you want for an introduction, or to let a line of speech finish before moving the player somewhere else. Keep the sound short, because the game is frozen for as long as it plays.

## Looping and stopping

If you set **Loop** to yes (the third argument, `true`), the sound repeats until something stops it, which is handy for ambient noise or background music:

```quest
play sound ("rain.mp3", false, true)
```

To stop it, use **Stop sound** in the same category:

```quest
stop sound
```

There are two things to know:

- Quest Viva plays **one sound at a time**. Starting another sound stops the one that's playing, so a looping background track is silenced the moment a door creaks.
- You can't select both **Wait** and **Loop**. The game would wait forever for a sound that never ends, so you get an error saying so.

So a room with ambient sound is usually set up like this. On the room's _Scripts_ tab, put the sound in **After entering the room**, with **Loop** set to yes, and **Stop sound** in **After leaving the room**:

![A room's scripts tab, playing a looping sound on entry and stopping it on exit](/images/play_audio_example1_loop.jpg)

For a full example, see the source of [PlayAudioExample.aslx](/examples/PlayAudioExample.aslx). It has ambient sound in one room and silence in another, a sound that plays before the player moves, and a button that makes a noise when you press it.

## Autoplay: why the first sound may not play

Browsers don't let a page make a sound until the player has done something on it, such as clicking or typing. This is true on desktops as well as phones, and it affects games that play a sound in the start script, before the player has done anything at all.

Quest Viva's player handles this for you. It runs the start of the game behind the loading screen, and if that tries to play a sound that the browser won't allow yet, it shows a **Begin** button before it shows the game. Clicking it is what the browser is waiting for, and the sound plays as the player first sees the game. A game that doesn't play a sound at the start doesn't show the button, even if it has sounds for later.

This covers **Play a sound**, an `<audio>` element with `autoplay`, and your own JavaScript that calls `play()`. If a timer plays a sound before the player has done anything, it plays as soon as they click or type.

You don't need to do anything about this, but it's worth knowing why a game that plays music at the start asks the player to click first. Sounds that start when the player types or clicks something are never affected.

## More than one sound at a time

If you need background music *and* sound effects, or you want to control the volume, add your own HTML `<audio>` element instead of using **Play a sound**. It works separately, so it plays alongside anything that **Play a sound** is doing:

```quest
msg ("<audio id='music' src='" + GetFileURL("theme.mp3") + "' autoplay loop></audio>")
```

`GetFileURL` turns the filename into an address that works wherever the game is played, and the `id` lets later scripts find the element:

```quest
JS.eval ("document.getElementById('music').volume = 0.3;")
JS.eval ("document.getElementById('music').pause();")
JS.eval ("document.getElementById('music').play();")
```

If you add `controls` instead of `autoplay`, the player gets a play button to press themselves, which is the simplest answer to the autoplay rules if you'd rather not rely on the **Begin** screen:

```quest
msg ("<audio src='" + GetFileURL("theme.mp3") + "' controls></audio>")
```

![An audio player's controls in the game text](/images/audio_controls.jpg)

One catch: an `<audio>` element is part of the game text, so clearing the screen removes it and the sound stops. A sound that you start with **Play a sound** keeps going, because it isn't part of the text. If your music has to survive a screen clear, use **Play a sound** for the music, and `<audio>` elements for the effects.

## A YouTube video

**Play YouTube video** in the **Output** category adds a video to the game text. It takes the video's ID, which is the part of the YouTube address after `v=`. For `https://www.youtube.com/watch?v=7vIi0U4rSX4`, the ID is `7vIi0U4rSX4`:

```quest
ShowYouTube ("7vIi0U4rSX4")
```

The video appears where the text has got to, starts playing automatically, and scrolls away with the text like everything else. You can add more than one video.

The video fills the width of the text, up to 560 pixels, in the usual widescreen shape. So it also fits on a phone screen.

If you'd rather write the HTML yourself, to change its size for example, this is the equivalent:

```quest
msg ("<iframe src='https://www.youtube.com/embed/7vIi0U4rSX4?autoplay=1&rel=0' style='width:100%; max-width:560px; aspect-ratio:16/9; border:0;' allow='autoplay; fullscreen' allowfullscreen></iframe>")
```

`?autoplay=1&rel=0` matches what **Play YouTube video** does: the video starts straight away, and YouTube doesn't suggest other people's videos at the end. Autoplay here is subject to the same browser rules as sound.

Either way, the video comes from YouTube while the game is being played, so the player needs an internet connection, and the video disappears if it's ever removed from YouTube. There's no similar command for Vimeo.

## Your own video files

There's no script command for playing a video file, so upload the file with **Manage assets** on the toolbar, and write the tag yourself:

```quest
msg ("<video src='" + GetFileURL("cutscene.mp4") + "' controls style='width:100%; max-width:640px;'></video>")
```

Use MP4 (H.264), because it's the only format that every browser plays. Do not use Ogg Video: Safari won't play it at all.

A video that's too wide for the text column is scaled down to fit, like a picture, but it's still worth setting a width, as above. `width:100%` makes the video fill the column on a phone, and `max-width` stops it getting too wide on a desktop.

`controls` gives the player play, pause and volume controls. You can add `autoplay` and `loop` too. To control the video from a script, give it an `id` and use `JS.eval`, just as with `<audio>`. Clearing the screen removes the video too.

Video files are big, and everything that you upload adds to the size of the game. See [Size limitations](/publishing#size-limitations). A few seconds of video can be bigger than all the rest of the game, so think about [hosting the game yourself](/publishing/hosting), where there's no limit.

## See also

- [Pictures](/howto/media/pictures)
- [Calling the game from JavaScript](/customise/javascript) - what else JavaScript can do
