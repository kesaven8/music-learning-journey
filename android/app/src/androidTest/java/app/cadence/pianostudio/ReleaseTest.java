package app.cadence.pianostudio;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import androidx.lifecycle.Lifecycle;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class ReleaseTest {
    private final Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();

    @Test
    public void offlineAssetsAndPermissions() throws Exception {
        assertEquals("app.cadence.pianostudio", context.getPackageName());
        assertEquals(PackageManager.PERMISSION_DENIED,
                context.checkSelfPermission(Manifest.permission.INTERNET));
        try (InputStream page = context.getAssets().open("public/index.html")) {
            assertTrue(page.read() >= 0);
        }
    }

    private void awaitScript(ActivityScenario<MainActivity> scenario, String expression)
            throws InterruptedException {
        for (int attempt = 0; attempt < 80; attempt++) {
            CountDownLatch done = new CountDownLatch(1);
            AtomicReference<String> value = new AtomicReference<>();
            scenario.onActivity(activity -> activity.getBridge().getWebView()
                    .evaluateJavascript(expression, result -> {
                        value.set(result);
                        done.countDown();
                    }));
            if (done.await(1, TimeUnit.SECONDS) && "true".equals(value.get())) return;
            Thread.sleep(125);
        }
        fail("WebView condition timed out: " + expression);
    }

    @Test
    public void shareAndResume() throws Exception {
        Intent share = new Intent(context, MainActivity.class)
                .setAction(Intent.ACTION_SEND)
                .setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, "https://youtu.be/abc12345678")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(share)) {
            awaitScript(scenario, "document.querySelector('#link')?.value?.includes('abc12345678')");
            scenario.moveToState(Lifecycle.State.CREATED);
            scenario.moveToState(Lifecycle.State.RESUMED);
            awaitScript(scenario, "!!document.querySelector('.song')");
        }
    }
}
