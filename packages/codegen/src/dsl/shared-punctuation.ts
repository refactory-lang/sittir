import { preference } from './dsl-authoring.ts';

export const sharedPunctuation = {
	'"("/before': preference('tight'),
	'"("/after': preference('tight'),
	'")"/before': preference('tight'),
	'"["/after': preference('tight'),
	'"]"/before': preference('tight'),
	'"."/before': preference('tight'),
	'"."/after': preference('tight'),
	'","/before': preference('tight'),
	'";"/before': preference('tight'),
	'_/separator/","/before': preference('tight')
};
