package app.vercel.kitna_re;

import android.net.Uri;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Open the verified app origin, never a URL supplied by an external intent. */
public final class MainActivity extends LauncherActivity {
    @Override
    protected Uri getLaunchingUrl() {
        return Uri.parse(getString(R.string.start_url));
    }
}
