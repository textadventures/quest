---
title: Sound and video
description: Play sound effects and music, loop and stop them, embed a YouTube video or a video file, and cope with browsers that block autoplay
---

You can add a door that creaks, some music when the player goes into the throne room, or a video between chapters. Quest Viva has script commands for sound, and one to add a YouTube video. For anything more, you need some lines of HTML.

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

In code, the two options are the second and third arguments. The second is "wait", and the third is "loop":

```quest
play sound ("door-creak.mp3", false, false)
```

The box accepts **.mp3**, **.wav** and **.ogg** files. MP3 is the safest choice, because every browser plays it, and the files are small. WAV also plays everywhere. But a WAV file is many times larger for the same sound, and everything that you upload adds to the size of the game. Some browsers do not play Ogg, so use it only if you know which browsers your players use.

You upload and package sounds in the same way as pictures. See [Adding picture files](/howto/media/pictures#adding-picture-files).

## Waiting for a sound to finish

If you select **Wait for sound to finish before continuing** (the second argument, `true`), the rest of the script waits until the sound ends. While it waits, the player cannot type. The command box disappears, and it comes back when the sound ends.

```quest
msg ("You put your shoulder to the door.")
play sound ("door-creak.mp3", true, false)
msg ("It gives, and you stumble into the dark.")
```

This is useful for an introduction, or to let some speech finish before the player moves to a different place. Keep the sound short, because the game stops while it plays.

## Looping and stopping

If you set **Loop** to yes (the third argument, `true`), the sound plays again and again until something stops it. This is useful for ambient noise or background music:

```quest
play sound ("rain.mp3", false, true)
```

To stop it, use **Stop sound** in the same category:

```quest
stop sound
```

There are two things to know:

- Quest Viva plays **one sound at a time**. When another sound starts, the sound that is playing stops. So a looping background track stops when a door creaks.
- You cannot select both **Wait** and **Loop**. The game would wait forever for a sound that never ends, so you get an error that says this.

So a room with ambient sound is usually set up like this. On the room's _Scripts_ tab, put the sound in **After entering the room**, with **Loop** set to yes. Then put **Stop sound** in **After leaving the room**:

![A room's scripts tab, playing a looping sound on entry and stopping it on exit](/images/play_audio_example1_loop.jpg)

For a full example, see the source of [PlayAudioExample.aslx](/examples/PlayAudioExample.aslx). It has ambient sound in one room, and silence in a different room. It also has a sound that plays before the player moves, and a button that makes a noise when you press it.

## Autoplay: why the first sound may not play

A browser does not let a page make a sound until the player does something on it, such as click or type. This is true on desktops and on phones. It affects games that play a sound in the start script, before the player does anything.

Quest Viva's player handles this for you. It runs the start of the game behind the loading screen. Sometimes the game tries to play a sound that the browser does not allow yet. Then the player shows a **Begin** button before it shows the game. When the player clicks it, the browser allows sound, and the sound plays as the player first sees the game. If a game does not play a sound at the start, it does not show the button, even if it has sounds for later.

This applies to **Play a sound**, an `<audio>` element with `autoplay`, and your own JavaScript that calls `play()`. If a timer plays a sound before the player does anything, the sound plays when the player first clicks or types.

You do not have to do anything about this. But now you know why a game that plays music at the start asks the player to click first. Sounds that start when the player types or clicks something are never affected.

## More than one sound at a time

You can need background music *and* sound effects, or you can want to control the volume. For this, do not use **Play a sound**. Add your own HTML `<audio>` element. It works separately, so it plays at the same time as **Play a sound**:

```quest
msg ("<audio id='music' src='" + GetFileURL("theme.mp3") + "' autoplay loop></audio>")
```

`GetFileURL` changes the filename into an address that works wherever the player plays the game. With the `id`, later scripts can find the element:

```quest
JS.eval ("document.getElementById('music').volume = 0.3;")
JS.eval ("document.getElementById('music').pause();")
JS.eval ("document.getElementById('music').play();")
```

If you add `controls` in place of `autoplay`, the player gets a play button to press. This is the easiest solution to the autoplay rules, if you do not want to use the **Begin** screen:

```quest
msg ("<audio src='" + GetFileURL("theme.mp3") + "' controls></audio>")
```

![An audio player's controls in the game text](/images/audio_controls.jpg)

But an `<audio>` element is in the game text. So when you clear the screen, Quest Viva removes it, and the sound stops. A sound that you start with **Play a sound** continues, because it is not part of the text. If your music must continue after a screen clear, use **Play a sound** for the music, and `<audio>` elements for the effects.

## A YouTube video

**Play YouTube video** in the **Output** category adds a video to the game text. It takes the video's ID. This is the part of the YouTube address after `v=`. For example, for `https://www.youtube.com/watch?v=7vIi0U4rSX4`, the ID is `7vIi0U4rSX4`:

```quest
ShowYouTube ("7vIi0U4rSX4")
```

The video shows at the current position in the text, and it starts to play automatically. It scrolls away with the text, as everything else does. You can add more than one video.

The video fills the width of the text, up to 560 pixels, in the usual widescreen shape. So it also fits on a phone screen.

You can also write the HTML yourself, for example to change its size. This is the same as the command:

```quest
msg ("<iframe src='https://www.youtube.com/embed/7vIi0U4rSX4?autoplay=1&rel=0' style='width:100%; max-width:560px; aspect-ratio:16/9; border:0;' allow='autoplay; fullscreen' allowfullscreen></iframe>")
```

`?autoplay=1&rel=0` does the same as **Play YouTube video**. The video starts immediately, and at the end YouTube does not suggest other people's videos. The same browser rules apply to autoplay here as to sound.

In both cases, the player gets the video from YouTube during the game. So the player needs an internet connection, and the video disappears if someone removes it from YouTube. There is no similar command for Vimeo.

## Your own video files

There is no script command to play a video file. Upload the file with **Manage assets** on the toolbar, and write the tag yourself:

```quest
msg ("<video src='" + GetFileURL("cutscene.mp4") + "' controls style='width:100%; max-width:640px;'></video>")
```

Use MP4 (H.264), because it is the only format that every browser plays. Do not use Ogg Video, because Safari does not play it.

If a video is too wide for the text column, Quest Viva makes it smaller to fit, as it does for a picture. But it is still a good idea to set a width, as above. `width:100%` makes the video fill the column on a phone. `max-width` stops it from becoming too wide on a desktop.

`controls` gives the player play, pause and volume controls. You can also add `autoplay` and `loop`. To control the video from a script, give it an `id` and use `JS.eval`, as for `<audio>`. When you clear the screen, the video goes too.

Video files are large, and everything that you upload adds to the size of the game. See [Size limitations](/publishing#size-limitations). A few seconds of video can be larger than all of the rest of the game. So think about [hosting the game yourself](/publishing/hosting), where there is no limit.

## See also

- [Pictures](/howto/media/pictures)
- [Calling the game from JavaScript](/customise/javascript) - what else JavaScript can do
