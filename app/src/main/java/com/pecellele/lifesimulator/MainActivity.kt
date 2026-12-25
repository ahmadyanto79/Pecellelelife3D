package com.pecellele.lifesimulator

import android.annotation.SuppressLint
import android.annotation.TargetApi
import android.app.Activity
import android.content.Context
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

class MainActivity : Activity() {

    private var rootContainer: FrameLayout? = null
    private var webView: WebView? = null
    private var lastBackPressed: Long = 0L

    private object Api30FullscreenHelper {
        @TargetApi(Build.VERSION_CODES.R)
        fun apply(window: Window) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let { controller ->
                controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                controller.systemBarsBehavior =
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        }
    }

    private object Api31VibratorHelper {
        @TargetApi(Build.VERSION_CODES.S)
        fun vibrate(context: Context, durationMs: Long) {
            val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            vm?.defaultVibrator?.vibrate(
                VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE)
            )
        }
    }

    private object Api26VibratorHelper {
        @TargetApi(Build.VERSION_CODES.O)
        @Suppress("DEPRECATION")
        fun vibrate(context: Context, durationMs: Long) {
            val v = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            v?.vibrate(
                VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE)
            )
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun exitApp() {
            runOnUiThread {
                try {
                    finishAffinity()
                } catch (_: Throwable) {
                    finish()
                }
            }
        }

        @JavascriptInterface
        fun vibrate(ms: Int) {
            try {
                val duration = ms.coerceIn(10, 150).toLong()
                when {
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
                        Api31VibratorHelper.vibrate(applicationContext, duration)
                    }
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.O -> {
                        Api26VibratorHelper.vibrate(applicationContext, duration)
                    }
                    else -> {
                        @Suppress("DEPRECATION")
                        val v = applicationContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                        @Suppress("DEPRECATION")
                        v?.vibrate(duration)
                    }
                }
            } catch (_: Throwable) {
            }
        }

        @JavascriptInterface
        fun showToast(message: String) {
            runOnUiThread {
                try {
                    Toast.makeText(this@MainActivity, message, Toast.LENGTH_SHORT).show()
                } catch (_: Throwable) {
                }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        try {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } catch (_: Throwable) {
        }

        val container = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#161210"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        rootContainer = container
        setContentView(container)

        container.post {
            enableImmersiveFullscreen()
        }

        initGameWebView()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun initGameWebView() {
        val container = rootContainer ?: return
        try {
            container.removeAllViews()
            webView?.let { old ->
                try {
                    old.destroy()
                } catch (_: Throwable) {
                }
            }
            webView = null

            val wv = WebView(this).apply {
                layoutParams = FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
                setBackgroundColor(Color.parseColor("#161210"))
                overScrollMode = View.OVER_SCROLL_NEVER
                isHorizontalScrollBarEnabled = false
                isVerticalScrollBarEnabled = false
                isLongClickable = false
                setOnLongClickListener { true }

                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    try { databaseEnabled = true } catch (_: Throwable) {}
                    allowFileAccess = true
                    allowContentAccess = true
                    useWideViewPort = true
                    loadWithOverviewMode = true
                    setSupportZoom(false)
                    builtInZoomControls = false
                    displayZoomControls = false
                    try { mediaPlaybackRequiresUserGesture = false } catch (_: Throwable) {}
                    cacheMode = WebSettings.LOAD_DEFAULT
                    try {
                        @Suppress("DEPRECATION")
                        allowFileAccessFromFileURLs = true
                        @Suppress("DEPRECATION")
                        allowUniversalAccessFromFileURLs = true
                    } catch (_: Throwable) {
                    }
                }

                addJavascriptInterface(AndroidBridge(), "AndroidBridge")

                webViewClient = object : WebViewClient() {
                    @TargetApi(Build.VERSION_CODES.O)
                    override fun onRenderProcessGone(
                        view: WebView?,
                        detail: RenderProcessGoneDetail?
                    ): Boolean {
                        Log.w("PecelLele", "WebView renderer gone, recovering safely...")
                        runOnUiThread {
                            initGameWebView()
                        }
                        return true
                    }
                }

                webChromeClient = object : WebChromeClient() {
                    override fun onConsoleMessage(cm: ConsoleMessage?): Boolean {
                        cm?.let {
                            Log.d("PecelLeleJS", "${it.message()} (${it.lineNumber()})")
                        }
                        return true
                    }
                }
            }

            webView = wv
            container.addView(wv)
            wv.loadUrl("file:///android_asset/www/index.html")
        } catch (t: Throwable) {
            Log.e("PecelLele", "WebView init error", t)
            showFallbackErrorView(t)
        }
    }

    private fun showFallbackErrorView(t: Throwable) {
        val container = rootContainer ?: return
        container.removeAllViews()

        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(48, 32, 48, 32)
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        val title = TextView(this).apply {
            text = "Pecel Lele Life Simulator"
            textSize = 20f
            setTextColor(Color.parseColor("#FBBF24"))
            gravity = Gravity.CENTER
        }

        val desc = TextView(this).apply {
            text = "Gagal memuat Android System WebView. Pastikan Android System WebView aktif di Play Store, lalu tekan Muat Ulang.\n\nDetail: ${t.javaClass.simpleName}: ${t.message}"
            textSize = 13f
            setTextColor(Color.parseColor("#E2E8F0"))
            gravity = Gravity.CENTER
            setPadding(0, 20, 0, 28)
        }

        val retryBtn = Button(this).apply {
            text = "MUAT ULANG GAME"
            setOnClickListener { initGameWebView() }
        }

        box.addView(title)
        box.addView(desc)
        box.addView(retryBtn)
        container.addView(box)
    }

    private fun enableImmersiveFullscreen() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Api30FullscreenHelper.apply(window)
            } else {
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = (
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        or View.SYSTEM_UI_FLAG_FULLSCREEN
                    )
            }
        } catch (_: Throwable) {
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            enableImmersiveFullscreen()
        }
    }

    override fun onPause() {
        try {
            webView?.evaluateJavascript("if(window.onAndroidPause) window.onAndroidPause();", null)
            webView?.onPause()
        } catch (_: Throwable) {
        }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        try {
            webView?.onResume()
        } catch (_: Throwable) {
        }
        rootContainer?.post { enableImmersiveFullscreen() }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val wv = webView
        if (wv == null) {
            finish()
            return
        }
        try {
            wv.evaluateJavascript(
                "(function(){ return window.onAndroidBack ? window.onAndroidBack() : false; })()"
            ) { result ->
                if (result != "true") {
                    val now = System.currentTimeMillis()
                    if (now - lastBackPressed < 2000L) {
                        finish()
                    } else {
                        lastBackPressed = now
                        Toast.makeText(
                            this,
                            "Tekan kembali sekali lagi untuk keluar",
                            Toast.LENGTH_SHORT
                        ).show()
                    }
                }
            }
        } catch (_: Throwable) {
            finish()
        }
    }

    override fun onDestroy() {
        try {
            rootContainer?.removeAllViews()
            webView?.apply {
                stopLoading()
                destroy()
            }
            webView = null
        } catch (_: Throwable) {
        }
        super.onDestroy()
    }
}
