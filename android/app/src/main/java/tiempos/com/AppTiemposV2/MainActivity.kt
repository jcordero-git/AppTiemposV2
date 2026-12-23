package tiempos.com.apptiemposv2
import expo.modules.splashscreen.SplashScreenManager

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.widget.TextView

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper
import tiempos.com.apptiemposv2.screencapture.FloatingBubbleService
import tiempos.com.apptiemposv2.screencapture.ScreenCaptureModule

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    // setTheme(R.style.AppTheme);
    // @generated begin expo-splashscreen - expo prebuild (DO NOT MODIFY) sync-f3ff59a738c56c9a6119210cb55f0b613eb8b6af
    SplashScreenManager.registerOnActivity(this)
    // @generated end expo-splashscreen
    super.onCreate(null)
    window?.setSoftInputMode(
      WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN or
        WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
    )
  }

  private fun suppressDeviceKeyboard(clearNoImeFocus: Boolean) {
    window?.setSoftInputMode(
      WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN or
        WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
    )
    val focused = currentFocus
    if (
      clearNoImeFocus &&
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP &&
      focused is TextView &&
      !focused.showSoftInputOnFocus
    ) {
      focused.clearFocus()
    }
    val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
    val token = (currentFocus ?: window?.decorView)?.windowToken
    if (imm != null && token != null) {
      imm.hideSoftInputFromWindow(token, 0)
    }
  }

  override fun onPause() {
    suppressDeviceKeyboard(clearNoImeFocus = true)
    super.onPause()
  }

  override fun onResume() {
    super.onResume()
    suppressDeviceKeyboard(clearNoImeFocus = true)
    val decor = window?.decorView ?: return
    decor.post { suppressDeviceKeyboard(clearNoImeFocus = true) }
    decor.postDelayed({ suppressDeviceKeyboard(clearNoImeFocus = true) }, 120L)
    decor.postDelayed({ suppressDeviceKeyboard(clearNoImeFocus = true) }, 300L)
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    suppressDeviceKeyboard(clearNoImeFocus = true)
    if (hasFocus) {
      val decor = window?.decorView ?: return
      decor.post { suppressDeviceKeyboard(clearNoImeFocus = true) }
      decor.postDelayed({ suppressDeviceKeyboard(clearNoImeFocus = true) }, 120L)
    }
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    if (intent.action == FloatingBubbleService.ACTION_SCREEN_CAPTURE_RESULT) {
      ScreenCaptureModule.notifyPendingCaptureIfReady()
    }
  }

  /**
    * Bloquear cualquier accion por defecto del boton back del sistema
    * para evitar que la aplicacion se minimice, regrese o cierre.
    */
  override fun invokeDefaultOnBackPressed() {
      // Intencionalmente vacio: no realiza ninguna accion cuando se presiona back en el dispositivo movil.
  }
}
