package in.familywealth.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;

import androidx.core.app.NotificationCompat;

import java.util.Locale;

public class MedicineAlarmReceiver extends BroadcastReceiver {

    public static final String CHANNEL_ID = "fwa_medicine_alarms_v2";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_SPEECH = "speech";
    public static final String EXTRA_ALARM_ID = "alarm_id";
    public static final String EXTRA_IS_CALL = "is_call";

    private static TextToSpeech activeTts;
    private static MediaPlayer activeRingtone;

    @Override
    public void onReceive(Context context, Intent intent) {
        String title = intent.getStringExtra(EXTRA_TITLE);
        String speech = intent.getStringExtra(EXTRA_SPEECH);
        int alarmId = intent.getIntExtra(EXTRA_ALARM_ID, (int) (System.currentTimeMillis() & 0xffff));
        boolean isCall = intent.getBooleanExtra(EXTRA_IS_CALL, true);

        if (title == null || title.isEmpty()) {
            title = isCall ? "📞 दवाई AI कॉल रिमाइंडर" : "🔔 दवाई लेने का समय";
        }
        if (speech == null || speech.isEmpty()) {
            speech = "नमस्ते, यह आपकी दवाई लेने का समय है। कृपया अपनी दवाई ले लें।";
        }

        createNotificationChannel(context);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        openIntent.putExtra("open_route", "/medical");
        PendingIntent pendingOpen = PendingIntent.getActivity(
                context,
                alarmId,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(speech)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(speech))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(isCall ? NotificationCompat.CATEGORY_CALL : NotificationCompat.CATEGORY_ALARM)
                .setAutoCancel(true)
                .setContentIntent(pendingOpen)
                .setFullScreenIntent(pendingOpen, true);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(alarmId, builder.build());
        }

        triggerVibration(context);
        playAlarmAndSpeakHindi(context.getApplicationContext(), speech, isCall);
    }

    private void createNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
            if (existing == null) {
                Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (soundUri == null) soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL_ID,
                        "दवाई अलार्म व AI कॉल",
                        NotificationManager.IMPORTANCE_HIGH
                );
                ch.enableVibration(true);
                ch.setVibrationPattern(new long[]{0, 600, 300, 600, 300, 600});
                AudioAttributes aa = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                if (soundUri != null) ch.setSound(soundUri, aa);
                nm.createNotificationChannel(ch);
            }
        }
    }

    private void triggerVibration(Context context) {
        try {
            Vibrator v = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                long[] pattern = new long[]{0, 500, 250, 500, 250, 500};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createWaveform(pattern, -1));
                } else {
                    v.vibrate(pattern, -1);
                }
            }
        } catch (Exception ignored) {}
    }

    public static void playAlarmAndSpeakHindi(Context appCtx, String speech, boolean isCall) {
        try {
            if (activeRingtone != null) {
                try { activeRingtone.stop(); activeRingtone.release(); } catch (Exception ignored) {}
                activeRingtone = null;
            }
            Uri toneUri = RingtoneManager.getDefaultUri(isCall ? RingtoneManager.TYPE_RINGTONE : RingtoneManager.TYPE_ALARM);
            if (toneUri == null) toneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            if (toneUri != null) {
                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
                mp.setDataSource(appCtx, toneUri);
                mp.setLooping(false);
                mp.prepare();
                mp.start();
                activeRingtone = mp;
                new Handler(Looper.getMainLooper()).postDelayed(() -> {
                    try {
                        if (activeRingtone != null) {
                            activeRingtone.stop();
                            activeRingtone.release();
                            activeRingtone = null;
                        }
                    } catch (Exception ignored) {}
                    speakTextHindi(appCtx, speech);
                }, 4200);
                return;
            }
        } catch (Exception ignored) {}
        speakTextHindi(appCtx, speech);
    }

    public static void speakTextHindi(Context appCtx, String speech) {
        try {
            if (activeTts != null) {
                try { activeTts.stop(); activeTts.shutdown(); } catch (Exception ignored) {}
            }
            final String textToRead = speech;
            activeTts = new TextToSpeech(appCtx, status -> {
                if (status == TextToSpeech.SUCCESS && activeTts != null) {
                    int res = activeTts.setLanguage(new Locale("hi", "IN"));
                    if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                        activeTts.setLanguage(Locale.getDefault());
                    }
                    activeTts.setSpeechRate(0.95f);
                    activeTts.speak(textToRead, TextToSpeech.QUEUE_FLUSH, null, "fwa_med_tts");
                }
            });
        } catch (Exception ignored) {}
    }

    public static void stopSoundAndTts() {
        try {
            if (activeRingtone != null) {
                activeRingtone.stop();
                activeRingtone.release();
                activeRingtone = null;
            }
        } catch (Exception ignored) {}
        try {
            if (activeTts != null) {
                activeTts.stop();
            }
        } catch (Exception ignored) {}
    }
}
