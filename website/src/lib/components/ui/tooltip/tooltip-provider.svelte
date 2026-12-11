<script lang="ts">
	import { Tooltip as TooltipPrimitive } from "bits-ui";

	// a tooltip opens on focus from the keyboard only, not when focus is given back to its
	// trigger (a dialog or menu closing, the window becoming active again)
	let {
		delayDuration = 0,
		ignoreNonKeyboardFocus = true,
		...restProps
	}: TooltipPrimitive.ProviderProps = $props();
</script>

<TooltipPrimitive.Provider {delayDuration} {ignoreNonKeyboardFocus} {...restProps} />
